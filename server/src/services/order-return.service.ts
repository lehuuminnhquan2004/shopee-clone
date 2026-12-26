import { prisma } from "../lib/prisma.js";
import type { HandoverMethod, Prisma } from "../generated/prisma/client.js";
import { AUTO_COMPLETE_AFTER_MS } from "./order-completion.service.js";
import { randomUUID } from "node:crypto";

const RETURN_HANDOVER_WINDOW_MS = 5 * 24 * 60 * 60 * 1000;

export class OrderReturnError extends Error {
    constructor(
        public readonly status: number,
        public readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = "OrderReturnError";
    }
}

async function lockReturnOrder(
    tx: Prisma.TransactionClient,
    orderId: bigint,
    buyerId?: bigint,
) {
    const lockedRows = buyerId === undefined
        ? await tx.$queryRaw<{ id: bigint }[]>`
            SELECT "id" FROM "orders"
            WHERE "id" = ${orderId}
            FOR UPDATE
        `
        : await tx.$queryRaw<{ id: bigint }[]>`
            SELECT "id" FROM "orders"
            WHERE "id" = ${orderId} AND "user_id" = ${buyerId}
            FOR UPDATE
        `;

    if (lockedRows.length === 0) {
        throw new OrderReturnError(404, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng.");
    }

    return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: {
            id: true,
            userId: true,
            status: true,
            deliveredAt: true,
            paidAt: true,
            totalAmount: true,
            checkout: { select: { paymentMethod: true } },
            settlement: { select: { id: true } },
            orderReturn: { include: { refund: true } },
            receiverName: true,
            receiverPhone: true,
            shippingAddress: true,
            shipment: {
                select: {
                    pickupAddress: true,
                    pickupContactName: true,
                    pickupContactPhone: true,
                },
            },
        },
    });
}

export async function requestOrderReturn(input: {
    orderId: bigint;
    buyerId: bigint;
    reason: string;
    handoverMethod: HandoverMethod;
}) {
    return prisma.$transaction(async (tx) => {
        const order = await lockReturnOrder(tx, input.orderId, input.buyerId);
        const existing = order.orderReturn;

        if (existing) {
            if (existing.status === "rejected" || existing.status === "cancelled") {
                throw new OrderReturnError(
                    409,
                    "RETURN_ALREADY_REJECTED",
                    "Yêu cầu trước đó đã bị từ chối.",
                );
            }

            return {
                orderId: order.id.toString(),
                returnId: existing.id.toString(),
                status: existing.status,
                handoverMethod: existing.handoverMethod,
                reused: true,
            };
        }

        if (
            order.status !== "delivered" ||
            order.deliveredAt === null ||
            order.paidAt === null ||
            order.checkout.paymentMethod !== "cod" ||
            order.settlement !== null ||
            order.totalAmount <= 0n
        ) {
            throw new OrderReturnError(
                409, "ORDER_NOT_RETURNABLE", "Đơn hàng chưa đủ điều kiện trả hàng.",
            );
        }

        if (Date.now() - order.deliveredAt.getTime() >= AUTO_COMPLETE_AFTER_MS) {
            throw new OrderReturnError(
                409, "RETURN_WINDOW_EXPIRED", "Đơn hàng đã hết hạn yêu cầu trả hàng.",
            );
        }

        const orderReturn = await tx.orderReturn.create({
            data: {
                orderId: order.id,
                reason: input.reason,
                handoverMethod: input.handoverMethod,
            },
        });

        await tx.order.update({
            where: { id: order.id },
            data: { status: "return_refund" },
        });

        return {
            orderId: order.id.toString(),
            returnId: orderReturn.id.toString(),
            status: orderReturn.status,
            handoverMethod: orderReturn.handoverMethod,
            reused: false,
        };
    }, { isolationLevel: "ReadCommitted" });
}

type ReturnDecision =
    | { action: "approve" }
    | { action: "reject"; reason: string };

export async function decideOrderReturn(orderId: bigint, decision: ReturnDecision) {
    return prisma.$transaction(async (tx) => {
        const order = await lockReturnOrder(tx, orderId);
        const request = order.orderReturn;

        if (!request) {
            throw new OrderReturnError(
                404, "RETURN_REQUEST_NOT_FOUND", "Không tìm thấy yêu cầu trả hàng.",
            );
        }

        if (
            order.status !== "return_refund" ||
            request.status !== "requested" ||
            order.settlement !== null
        ) {
            throw new OrderReturnError(
                409, "RETURN_DECISION_CONFLICT", "Yêu cầu không còn ở trạng thái chờ duyệt.",
            );
        }

        const now = new Date();

        if (decision.action === "reject") {
            const updated = await tx.orderReturn.update({
                where: { id: request.id },
                data: {
                    status: "rejected",
                    rejectReason: decision.reason,
                    decidedAt: now,
                },
            });

            await tx.order.update({
                where: { id: order.id },
                data: { status: "delivered" },
            });

            return {
                returnId: updated.id.toString(),
                status: updated.status,
            };
        }

        if (!request.handoverMethod) {
            throw new OrderReturnError(
                409,
                "HANDOVER_METHOD_MISSING",
                "Yêu cầu chưa chọn cách gửi trả hàng.",
            );
        }

        const shipmentMethod =
            request.handoverMethod === "pickup" ? "pickup" : "drop_off";

        const handoverDueAt = new Date(now.getTime() + RETURN_HANDOVER_WINDOW_MS);

        const shipment = await tx.shipment.create({
            data: {
                returnId: request.id,
                direction: "return_pickup",
                carrier: "SIMULATED",
                trackingCode: `RT${randomUUID().replaceAll("-", "").toUpperCase()}`,
                handoverMethod: shipmentMethod,
                pickupContactName: order.receiverName,
                pickupContactPhone: order.receiverPhone,
                pickupAddress: order.shippingAddress,
            },
            select: {
                id: true,
                trackingCode: true,
                status: true,
            },
        });

        const updated = await tx.orderReturn.update({
            where: { id: request.id },
            data: {
                status: "awaiting_return",
                decidedAt: now,
                handoverDueAt,
            },
        });

        return {
            returnId: updated.id.toString(),
            status: updated.status,
            handoverMethod: request.handoverMethod,
            handoverDueAt: handoverDueAt.toISOString(),
            shipment: {
                id: shipment.id.toString(),
                trackingCode: shipment.trackingCode,
                status: shipment.status,
            },
        };
    }, { isolationLevel: "ReadCommitted" });
}

type ReturnHandoverAction = "pickup" | "receive";

export async function confirmReturnHandover(
    orderId: bigint,
    action: ReturnHandoverAction,
) {
    return prisma.$transaction(async (tx) => {
        const order = await lockReturnOrder(tx, orderId)
        const request = order.orderReturn

        if (!request) {
            throw new OrderReturnError(
                404,
                "RETURN_REQUEST_NOT_FOUND",
                "Không tìm thấy yêu cầu trả hàng.",
            );
        }

        if (request.status === "cancelled") {
            throw new OrderReturnError(
                409,
                "RETURN_HANDOVER_EXPIRED",
                "Yêu cầu trả hàng đã bị hủy do quá hạn bàn giao.",
            );
        }

        if (order.status !== "return_refund" || order.settlement !== null) {
            throw new OrderReturnError(
                409,
                "RETURN_HANDOVER_CONFLICT",
                "Đơn hàng hiện không thể xác nhận bàn giao.",
            );
        }

        const shipment = await tx.shipment.findUnique({
            where: {
                returnId_direction: {
                    returnId: request.id,
                    direction: "return_pickup",
                },
            },
            select: {
                id: true,
                trackingCode: true,
                status: true,
                handoverMethod: true,
                pickedUpAt: true,
                deliveredAt: true,
            },
        });

        if (
            !shipment ||
            request.handoverMethod === null ||
            request.handoverMethod !== shipment.handoverMethod
        ) {
            throw new OrderReturnError(
                409,
                "RETURN_SHIPMENT_INCONSISTENT",
                "Vận đơn trả hàng thiếu hoặc không khớp phương thức bàn giao.",
            );
        }

        const isPickup = action === "pickup";
        const isCarrier = shipment.handoverMethod === "pickup";

        if (isPickup && !isCarrier) {
            throw new OrderReturnError(
                409,
                "RETURN_HANDOVER_METHOD_MISMATCH",
                "Đơn này cần được người mua mang trực tiếp đến kho.",
            );
        }
        // Gửi lại cùng thao tác thì trả dữ liệu đã lưu.
        const reused = isPickup
            ? request.handedOverAt !== null &&
            shipment.pickedUpAt !== null &&
            ["in_transit", "received", "refunded"].includes(request.status)
            : request.receivedAt !== null &&
            shipment.deliveredAt !== null &&
            ["received", "refunded"].includes(request.status);

        if (reused) {
            return {
                returnId: request.id.toString(),
                status: request.status,
                trackingCode: shipment.trackingCode,
                handedOverAt: request.handedOverAt?.toISOString() ?? null,
                receivedAt: request.receivedAt?.toISOString() ?? null,
                reused: true,
            };
        }

        // Kiểm tra trạng thái trong orderRetrun và shipment có hợp lệ với luồng hành động không
        const isFirstHandover = isPickup || !isCarrier;
        const expectedReturnStatus = isFirstHandover
            ? "awaiting_return"
            : "in_transit";
        const expectedShipmentStatus = isFirstHandover
            ? "created"
            : "in_transit";

        if (
            request.status !== expectedReturnStatus ||
            shipment.status !== expectedShipmentStatus ||
            (!isFirstHandover &&
                (request.handedOverAt === null || shipment.pickedUpAt === null))
        ) {
            throw new OrderReturnError(
                409,
                "RETURN_HANDOVER_CONFLICT",
                "Trạng thái yêu cầu hoặc vận đơn không phù hợp.",
            );
        }

        const now = new Date();

        if (isFirstHandover) {
            if (request.handoverDueAt === null) {
                throw new OrderReturnError(
                    409,
                    "RETURN_HANDOVER_DEADLINE_MISSING",
                    "Yêu cầu chưa có hạn bàn giao.",
                );
            }

            if (now.getTime() >= request.handoverDueAt.getTime()) {
                throw new OrderReturnError(
                    409,
                    "RETURN_HANDOVER_EXPIRED",
                    "Đã quá hạn 5 ngày để bàn giao hàng trả.",
                );
            }
        }

        await tx.shipment.update({
            where: { id: shipment.id },
            data: isPickup
                ? { status: "in_transit", pickedUpAt: now }
                : { status: "delivered", deliveredAt: now },
        });

        const updated = await tx.orderReturn.update({
            where: { id: request.id },
            data: isPickup
                ? { status: "in_transit", handedOverAt: now }
                : {
                    status: "received",
                    receivedAt: now,
                    ...(!isCarrier ? { handedOverAt: now } : {}),
                },
        });

        return {
            returnId: updated.id.toString(),
            status: updated.status,
            trackingCode: shipment.trackingCode,
            handedOverAt: updated.handedOverAt?.toISOString() ?? null,
            receivedAt: updated.receivedAt?.toISOString() ?? null,
            reused: false,
        };
    }, { isolationLevel: "ReadCommitted" });
}

export async function expireOrderReturn(orderId: bigint): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
        const order = await lockReturnOrder(tx, orderId);
        const request = order.orderReturn;
        const now = new Date();

        if (
            !request ||
            request.status !== "awaiting_return" ||
            request.handoverDueAt === null ||
            request.handoverDueAt.getTime() > now.getTime()
        ) {
            return false;
        }

        if (
            order.status !== "return_refund" ||
            order.settlement !== null ||
            request.handedOverAt !== null ||
            request.receivedAt !== null
        ) {
            throw new OrderReturnError(
                409,
                "RETURN_EXPIRATION_CONFLICT",
                "Yêu cầu quá hạn có trạng thái đơn hoặc thông tin bàn giao không khớp.",
            );
        }

        const shipment = await tx.shipment.findUnique({
            where: {
                returnId_direction: {
                    returnId: request.id,
                    direction: "return_pickup",
                },
            },
            select: {
                id: true,
                status: true,
                pickedUpAt: true,
                deliveredAt: true,
            },
        });

        if (
            !shipment ||
            shipment.status !== "created" ||
            shipment.pickedUpAt !== null ||
            shipment.deliveredAt !== null
        ) {
            throw new OrderReturnError(
                409,
                "RETURN_SHIPMENT_INCONSISTENT",
                "Vận đơn trả hàng thiếu hoặc không phù hợp để hủy do quá hạn.",
            );
        }

        await tx.shipment.update({
            where: { id: shipment.id },
            data: { status: "cancelled" },
        });

        await tx.orderReturn.update({
            where: { id: request.id },
            data: {
                status: "cancelled",
                cancelledAt: now,
            },
        });

        await tx.order.update({
            where: { id: order.id },
            data: { status: "delivered" },
        });

        return true;
    }, { isolationLevel: "ReadCommitted" });
}

//Từ chối hoặc chấp nhận hoàn tiền cho đơn
type ReturnInspection =
    | { passed: true }
    | { passed: false; reason: string };

export async function inspectOrderReturn(
    orderId: bigint,
    inspection: ReturnInspection,
) {
    return prisma.$transaction(async (tx) => {
        const order = await lockReturnOrder(tx, orderId);
        const request = order.orderReturn;

        if (!request) {
            throw new OrderReturnError(
                404,
                "RETURN_REQUEST_NOT_FOUND",
                "Không tìm thấy yêu cầu trả hàng.",
            );
        }

        // Xử lý lần gọi lại trước khi kiểm tra điều kiện ghi mới.
        if (request.inspectedAt !== null) {
            const inspectedAt = request.inspectedAt.toISOString();

            if (inspection.passed && request.status === "refunded") {
                const refund = request.refund;

                if (
                    !refund ||
                    refund.userId !== order.userId ||
                    refund.amount !== order.totalAmount
                ) {
                    throw new OrderReturnError(
                        409,
                        "REFUND_INCONSISTENT",
                        "Dữ liệu hoàn tiền cần được kiểm tra.",
                    );
                }

                return {
                    status: request.status,
                    inspectedAt,
                    refund: {
                        id: refund.id.toString(),
                        amount: refund.amount.toString(),
                    },
                    reused: true,
                };
            }

            if (!inspection.passed && request.status === "rejected") {
                const shipment = await tx.shipment.findUnique({
                    where: {
                        returnId_direction: {
                            returnId: request.id,
                            direction: "return_to_buyer",
                        },
                    },
                    select: { id: true, trackingCode: true, status: true },
                });

                if (!shipment || request.refund !== null || !request.rejectReason) {
                    throw new OrderReturnError(
                        409,
                        "RETURN_INSPECTION_INCONSISTENT",
                        "Dữ liệu gửi lại hàng cần được kiểm tra.",
                    );
                }

                return {
                    status: request.status,
                    inspectedAt,
                    rejectReason: request.rejectReason,
                    shipment: {
                        ...shipment,
                        id: shipment.id.toString(),
                    },
                    reused: true,
                };
            }

            throw new OrderReturnError(
                409,
                "RETURN_ALREADY_INSPECTED",
                "Yêu cầu đã có kết quả kiểm tra.",
            );
        }

        if (
            order.status !== "return_refund" ||
            request.status !== "received" ||
            request.receivedAt === null ||
            order.settlement !== null ||
            request.refund !== null
        ) {
            throw new OrderReturnError(
                409,
                "RETURN_INSPECTION_CONFLICT",
                "Đơn hàng chưa đủ điều kiện kiểm tra tại kho.",
            );
        }

        const inbound = await tx.shipment.findUnique({
            where: {
                returnId_direction: {
                    returnId: request.id,
                    direction: "return_pickup",
                },
            },
            select: { status: true, deliveredAt: true },
        });

        if (!inbound || inbound.status !== "delivered" || inbound.deliveredAt === null) {
            throw new OrderReturnError(
                409,
                "RETURN_SHIPMENT_NOT_RECEIVED",
                "Kho chưa xác nhận nhận vận đơn trả hàng.",
            );
        }

        const now = new Date();

        if (!inspection.passed) {
            const shipment = await tx.shipment.create({
                data: {
                    returnId: request.id,
                    direction: "return_to_buyer",
                    trackingCode: `RB-${randomUUID().replaceAll("-", "").toUpperCase()}`,
                    carrier: "SIMULATED",
                    handoverMethod: "pickup",
                    status: "created",
                },
                select: { id: true, trackingCode: true, status: true },
            });

            await tx.orderReturn.update({
                where: { id: request.id },
                data: {
                    status: "rejected",
                    rejectReason: inspection.reason,
                    inspectedAt: now,
                },
            });

            await tx.order.update({
                where: { id: order.id },
                data: { status: "delivered" },
            });

            return {
                status: "rejected" as const,
                inspectedAt: now.toISOString(),
                rejectReason: inspection.reason,
                shipment: {
                    ...shipment,
                    id: shipment.id.toString(),
                },
                reused: false,
            };
        }

        const { userId, totalAmount: amount } = order;

        if (
            order.paidAt === null ||
            order.checkout.paymentMethod !== "cod" ||
            amount <= 0n
        ) {
            throw new OrderReturnError(
                409,
                "ORDER_REFUND_CONFLICT",
                "Đơn hàng chưa đủ điều kiện hoàn tiền.",
            );
        }

        await tx.buyerWallet.upsert({
            where: { userId },
            create: { userId, balance: amount },
            update: { balance: { increment: amount } },
        });

        const refund = await tx.buyerWalletRefund.create({
            data: { returnId: request.id, userId, amount },
            select: { id: true, amount: true },
        });

        await tx.orderReturn.update({
            where: { id: request.id },
            data: { status: "refunded", inspectedAt: now },
        });

        return {
            status: "refunded" as const,
            inspectedAt: now.toISOString(),
            refund: {
                id: refund.id.toString(),
                amount: refund.amount.toString(),
            },
            reused: false,
        };
    }, { isolationLevel: "ReadCommitted" });
}

//helper kiểm tra xem đơn là trả về hay giao đi
type ForwardDirection = "return_to_buyer" | "return_to_shop";
type ReturnOrder = Awaited<ReturnType<typeof lockReturnOrder>>;

export function getForwardDirection(
    request: Pick<NonNullable<ReturnOrder["orderReturn"]>, "inspectedAt" | "status" | "rejectReason"> & {
        refund: { id: bigint } | null;
    },
): ForwardDirection | null {
    if (request.inspectedAt !== null) {
        if (request.status === "refunded" && request.refund !== null) {
            return "return_to_shop";
        }

        if (
            request.status === "rejected" &&
            request.refund === null &&
            request.rejectReason
        ) {
            return "return_to_buyer";
        }
    }

    return null;
}

export function getForwardRecipient(
    order: Pick<ReturnOrder, "shippingAddress" | "receiverName" | "receiverPhone" | "shipment">,
    direction: ForwardDirection,
) {
    if (direction === "return_to_buyer") {
        return {
            address: order.shippingAddress,
            name: order.receiverName,
            phone: order.receiverPhone,
        };
    }

    const shopAddress = order.shipment;

    if (
        !shopAddress?.pickupAddress ||
        !shopAddress.pickupContactName ||
        !shopAddress.pickupContactPhone
    ) {
        return null;
    }

    return {
        address: shopAddress.pickupAddress,
        name: shopAddress.pickupContactName,
        phone: shopAddress.pickupContactPhone,
    };
}


//service cho chuẩn bị, lấy hàng và giao thành công
type ForwardAction = "prepare" | "pickup" | "deliver";

export async function processReturnForward(
    orderId: bigint,
    action: ForwardAction,
) {
    return prisma.$transaction(async (tx) => {
        const order = await lockReturnOrder(tx, orderId);
        const request = order.orderReturn;

        if (!request) {
            throw new OrderReturnError(
                404,
                "RETURN_REQUEST_NOT_FOUND",
                "Không tìm thấy yêu cầu trả hàng.",
            );
        }

        const direction = getForwardDirection(request);
        if (!direction) {
            throw new OrderReturnError(
                409,
                "RETURN_FORWARD_CONFLICT",
                "Yêu cầu chưa có kết quả kiểm tra phù hợp để gửi hàng từ kho.",
            );
        }

        const recipient = getForwardRecipient(order, direction);
        if (!recipient) {
            throw new OrderReturnError(
                409,
                "SHOP_RETURN_ADDRESS_MISSING",
                "Vận đơn giao đi chưa có đủ thông tin để gửi hàng về shop.",
            );
        }

        const existing = await tx.shipment.findUnique({
            where: {
                returnId_direction: {
                    returnId: request.id,
                    direction,
                },
            },
        });

        function response(
            shipment: NonNullable<typeof existing>,
            reused: boolean,
        ) {
            return {
                id: shipment.id.toString(),
                trackingCode: shipment.trackingCode,
                direction: shipment.direction,
                status: shipment.status,
                pickupAddress: shipment.pickupAddress,
                pickupContactName: shipment.pickupContactName,
                pickupContactPhone: shipment.pickupContactPhone,
                recipient,
                pickedUpAt: shipment.pickedUpAt?.toISOString() ?? null,
                deliveredAt: shipment.deliveredAt?.toISOString() ?? null,
                reused,
            };
        }

        const hasWarehouseContact = Boolean(
            existing?.pickupAddress &&
            existing.pickupContactName &&
            existing.pickupContactPhone
        );

        if (action === "prepare") {
            if (
                existing &&
                hasWarehouseContact &&
                ["created", "in_transit", "delivered"].includes(existing.status)
            ) {
                return response(existing, true);
            }

            if (existing && existing.status !== "created") {
                throw new OrderReturnError(
                    409,
                    "RETURN_FORWARD_CONFLICT",
                    "Vận đơn hiện không thể chuẩn bị lại.",
                );
            }

            const warehouse = {
                pickupAddress: process.env.RETURN_WAREHOUSE_ADDRESS?.trim(),
                pickupContactName: process.env.RETURN_WAREHOUSE_CONTACT_NAME?.trim(),
                pickupContactPhone: process.env.RETURN_WAREHOUSE_CONTACT_PHONE?.trim(),
            };

            if (
                !warehouse.pickupAddress ||
                !warehouse.pickupContactName ||
                !warehouse.pickupContactPhone
            ) {
                throw new OrderReturnError(
                    409,
                    "WAREHOUSE_CONTACT_MISSING",
                    "Chưa cấu hình đủ thông tin kho gửi hàng.",
                );
            }

            const shipment = existing
                ? await tx.shipment.update({
                    where: { id: existing.id },
                    data: warehouse,
                })
                : await tx.shipment.create({
                    data: {
                        returnId: request.id,
                        direction,
                        trackingCode: `RF-${randomUUID().replaceAll("-", "").toUpperCase()}`,
                        carrier: "SIMULATED",
                        handoverMethod: "pickup",
                        status: "created",
                        ...warehouse,
                    },
                });

            return response(shipment, false);
        }

        if (!existing || !hasWarehouseContact) {
            throw new OrderReturnError(
                409,
                "RETURN_FORWARD_NOT_PREPARED",
                "Hãy chuẩn bị vận đơn trước khi xác nhận vận chuyển.",
            );
        }

        const isPickup = action === "pickup";

        const reused = isPickup
            ? existing.pickedUpAt !== null &&
                (existing.status === "in_transit" || existing.status === "delivered")
            : existing.status === "delivered" && existing.deliveredAt !== null;

        if (reused) return response(existing, true);

        const canPickup =
            existing.status === "created" &&
            existing.pickedUpAt === null &&
            existing.deliveredAt === null;

        const canDeliver =
            existing.status === "in_transit" &&
            existing.pickedUpAt !== null &&
            existing.deliveredAt === null;

        if (isPickup ? !canPickup : !canDeliver) {
            throw new OrderReturnError(
                409,
                "RETURN_FORWARD_CONFLICT",
                "Trạng thái vận đơn chưa phù hợp với thao tác này.",
            );
        }

        const now = new Date();

        const shipment = await tx.shipment.update({
            where: { id: existing.id },
            data: isPickup
                ? { status: "in_transit", pickedUpAt: now }
                : { status: "delivered", deliveredAt: now },
        });

        return response(shipment, false);
    }, { isolationLevel: "ReadCommitted" });
}
