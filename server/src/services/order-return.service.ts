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

