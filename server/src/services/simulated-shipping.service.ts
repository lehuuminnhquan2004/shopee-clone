import type { Prisma } from "../generated/prisma/client.js";
import { getDeliveryProofPath } from "../lib/deliveryProofStorage.js";
import { prisma } from "../lib/prisma.js";
import { ShipmentError } from "./shipment.service.js";

type ShipmentStockItem = {
    modelId: bigint | null;
    quantity: number;
};

async function deductShipmentStock(
    tx: Prisma.TransactionClient,
    items: ShipmentStockItem[],
): Promise<void> {
    if (items.length === 0) {
        throw new ShipmentError(
            409,
            "ORDER_ITEMS_REQUIRED",
            "Đơn hàng không có sản phẩm để bàn giao.",
        );
    }

    // Gom số lượng theo biến thể trước khi cập nhật kho.
    const quantityByModel = new Map<bigint, number>();

    for (const item of items) {
        if (
            item.modelId === null ||
            !Number.isSafeInteger(item.quantity) ||
            item.quantity <= 0
        ) {
            throw new ShipmentError(
                409,
                "INVALID_ORDER_ITEM",
                "Sản phẩm trong đơn không còn đủ thông tin để xuất kho.",
            );
        }

        const quantity =
            (quantityByModel.get(item.modelId) ?? 0) +
            item.quantity;

        if (!Number.isSafeInteger(quantity) || quantity > 2147483647) {
            throw new ShipmentError(
                409,
                "INVALID_ORDER_QUANTITY",
                "Tổng số lượng sản phẩm trong đơn không hợp lệ.",
            );
        }

        quantityByModel.set(item.modelId, quantity);
    }

    // Cùng thứ tự khóa kho với reserveCheckoutStock.
    const sortedModels = [...quantityByModel.entries()].sort(
        ([modelIdA], [modelIdB]) =>
            modelIdA < modelIdB ? -1 : modelIdA > modelIdB ? 1 : 0,
    );

    for (const [modelId, quantity] of sortedModels) {
        const affectedRows = await tx.$executeRaw`
            UPDATE "inventories"
            SET
                "stock" = "stock" - ${quantity},
                "reserved_stock" = "reserved_stock" - ${quantity},
                "updated_at" = CURRENT_TIMESTAMP
            WHERE
                "model_id" = ${modelId}
                AND "stock" >= ${quantity}
                AND "reserved_stock" >= ${quantity}
                AND "stock" >= "reserved_stock"
        `;

        if (affectedRows !== 1) {
            throw new ShipmentError(
                409,
                "SHIPMENT_STOCK_CONFLICT",
                "Tồn kho hoặc số lượng giữ hàng không hợp lệ. " +
                "Không thể xác nhận nhận hàng.",
            );
        }
    }
}

//Xác nhận đã lấy hàng của dvvc
export async function confirmSimulatedPickup(shipmentId: bigint) {
    const result = await prisma.$transaction(
        async (tx) => {
            // Khóa Order
            const lockedOrders = await tx.$queryRaw<
                Array<{ id: bigint }>
            >`
                SELECT o."id"
                FROM "orders" AS o
                INNER JOIN "shipments" AS s
                    ON s."order_id" = o."id"
                WHERE s."id" = ${shipmentId} AND s."direction" = 'delivery'
                FOR UPDATE OF o
            `;

            const lockedOrder = lockedOrders[0];

            if (!lockedOrder) {
                throw new ShipmentError(
                    404,
                    "SHIPMENT_NOT_FOUND",
                    "Không tìm thấy vận đơn.",
                );
            }

            // Sau Order, khóa Shipment trước khi đọc trạng thái
            const lockedShipments = await tx.$queryRaw<
                Array<{ id: bigint }>
            >`
                SELECT "id"
                FROM "shipments"
                WHERE "id" = ${shipmentId}
                  AND "order_id" = ${lockedOrder.id}
                FOR UPDATE
            `;

            if (lockedShipments.length === 0) {
                throw new ShipmentError(
                    409,
                    "SHIPMENT_STATE_CONFLICT",
                    "Vận đơn đã thay đổi. Vui lòng tải lại danh sách.",
                );
            }

            const shipment = await tx.shipment.findUniqueOrThrow({
                where: {
                    id: shipmentId,
                },
                select: {
                    id: true,
                    trackingCode: true,
                    carrier: true,
                    status: true,
                    pickedUpAt: true,
                    order: {
                        select: {
                            id: true,
                            orderCode: true,
                            status: true,
                            shippedAt: true,
                        },
                    },
                },
            });

            if (shipment.carrier !== "SIMULATED") {
                throw new ShipmentError(
                    409,
                    "SHIPMENT_CARRIER_CONFLICT",
                    "Chỉ được xác nhận vận đơn của đơn vị vận chuyển giả lập.",
                );
            }

            const order = shipment.order;

            if (!order) {
                throw new ShipmentError(
                    404,
                    "SHIPMENT_NOT_FOUND",
                    "Không tìm thấy vận đơn.",
                );
            }

            //Đơn đã được cập nhập rồi
            if (
                shipment.status === "picked_up" &&
                order.status === "shipping" &&
                shipment.pickedUpAt !== null &&
                order.shippedAt !== null
            ) {
                return {
                    reused: true,
                    shipment,
                    order,
                };
            }

            //CHỉ cho phép chuyển trạng thái của created và to_ship
            if (
                shipment.status !== "created" ||
                order.status !== "to_ship" ||
                shipment.pickedUpAt !== null ||
                order.shippedAt !== null
            ) {
                throw new ShipmentError(
                    409,
                    "SHIPMENT_PICKUP_CONFLICT",
                    "Trạng thái đơn hàng hoặc vận đơn không phù hợp để nhận hàng.",
                );
            }

            const items = await tx.orderItem.findMany({
                where: {
                    orderId: order.id,
                },
                select: {
                    modelId: true,
                    quantity: true,
                },
            });

            //Trừ kho
            await deductShipmentStock(tx, items);

            //Dùng cùng 1 thời điểm cho 2 bản ghi
            const receivedAt = new Date();

            const updatedShipment = await tx.shipment.update({
                where: {
                    id: shipment.id,
                },
                data: {
                    status: "picked_up",
                    pickedUpAt: receivedAt,
                },
                select: {
                    id: true,
                    trackingCode: true,
                    status: true,
                    pickedUpAt: true,
                },
            });

            const updatedOrder = await tx.order.update({
                where: {
                    id: order.id,
                },
                data: {
                    status: "shipping",
                    shippedAt: receivedAt,
                },
                select: {
                    id: true,
                    orderCode: true,
                    status: true,
                    shippedAt: true,
                },
            });

            return {
                reused: false,
                shipment: updatedShipment,
                order: updatedOrder,
            };
        },
        {
            isolationLevel: "ReadCommitted",
            maxWait: 5000,
            timeout: 10000,
        },
    );

    return {
        reused: result.reused,
        shipment: {
            id: result.shipment.id.toString(),
            trackingCode: result.shipment.trackingCode,
            status: result.shipment.status,
            pickedUpAt:
                result.shipment.pickedUpAt?.toISOString() ?? null,
        },
        order: {
            id: result.order.id.toString(),
            orderCode: result.order.orderCode,
            status: result.order.status,
            shippedAt:
                result.order.shippedAt?.toISOString() ?? null,
        },
    };
}

//Xác nhận giao hàng thành công
export async function confirmSimulatedDelivery(
    shipmentId: bigint,
    proofImageKey: string,
) {
    //Kiểm tra ảnh và tạo duong dan
    getDeliveryProofPath(proofImageKey);

    const result = await prisma.$transaction(
        async (tx) => {
            // Giữ cùng thứ tự khóa với luồng nhận hàng.
            const lockedOrders = await tx.$queryRaw<
                Array<{ id: bigint }>
            >`
                SELECT o."id"
                FROM "orders" AS o
                INNER JOIN "shipments" AS s
                    ON s."order_id" = o."id"
                WHERE s."id" = ${shipmentId} AND s."direction" = 'delivery'
                FOR UPDATE OF o
            `;

            const lockedOrder = lockedOrders[0];

            if (!lockedOrder) {
                throw new ShipmentError(
                    404,
                    "SHIPMENT_NOT_FOUND",
                    "Không tìm thấy vận đơn.",
                );
            }

            const lockedShipments = await tx.$queryRaw<
                Array<{ id: bigint }>
            >`
                SELECT "id"
                FROM "shipments"
                WHERE "id" = ${shipmentId}
                  AND "order_id" = ${lockedOrder.id}
                FOR UPDATE
            `;

            if (lockedShipments.length === 0) {
                throw new ShipmentError(
                    409,
                    "SHIPMENT_STATE_CONFLICT",
                    "Vận đơn đã thay đổi. Vui lòng tải lại danh sách.",
                );
            }

            const shipment = await tx.shipment.findUniqueOrThrow({
                where: {
                    id: shipmentId,
                },
                select: {
                    id: true,
                    trackingCode: true,
                    carrier: true,
                    status: true,
                    pickedUpAt: true,
                    deliveredAt: true,
                    proofImageUrl: true,
                    order: {
                        select: {
                            id: true,
                            orderCode: true,
                            status: true,
                            shippedAt: true,
                            deliveredAt: true,
                            paidAt: true,
                            checkout: {
                                select: {
                                    paymentMethod: true,
                                }
                            }
                        },
                    },
                },
            });

            if (shipment.carrier !== "SIMULATED") {
                throw new ShipmentError(
                    409,
                    "SHIPMENT_CARRIER_CONFLICT",
                    "Chỉ được xử lý vận đơn của đơn vị vận chuyển giả lập.",
                );
            }

            const order = shipment.order;

            if (!order) {
                throw new ShipmentError(
                    404,
                    "SHIPMENT_NOT_FOUND",
                    "Không tìm thấy vận đơn.",
                );
            }

            // Đã giao thành công trước đó:
            // giữ nguyên ảnh, thời gian và trạng thái hiện tại.
            if (
                shipment.status === "delivered" &&
                (
                    order.status === "delivered" ||
                    order.status === "completed"
                ) &&
                shipment.deliveredAt !== null &&
                order.deliveredAt !== null &&
                shipment.proofImageUrl !== null &&
                shipment.proofImageUrl.trim() !== ""
            ) {
                return {
                    reused: true,
                    shipment,
                    order,
                };
            }

            const canDeliver =
                (
                    shipment.status === "picked_up" ||
                    shipment.status === "in_transit"
                ) &&
                order.status === "shipping" &&
                shipment.pickedUpAt !== null &&
                order.shippedAt !== null &&
                shipment.deliveredAt === null &&
                order.deliveredAt === null &&
                shipment.proofImageUrl === null;

            if (!canDeliver) {
                throw new ShipmentError(
                    409,
                    "SHIPMENT_DELIVERY_CONFLICT",
                    "Trạng thái đơn hàng hoặc vận đơn không phù hợp để xác nhận giao thành công.",
                );
            }

            const deliveredAt = new Date();

            const updatedShipment = await tx.shipment.update({
                where: {
                    id: shipment.id,
                },
                data: {
                    status: "delivered",
                    deliveredAt,
                    proofImageUrl: proofImageKey,
                },
                select: {
                    id: true,
                    trackingCode: true,
                    status: true,
                    deliveredAt: true,
                    proofImageUrl: true,
                },
            });

            const shouldMarkPaid =
                order.checkout.paymentMethod === "cod" &&
                order.paidAt === null;

            const updatedOrder = await tx.order.update({
                where: {
                    id: order.id,
                },
                data: {
                    status: "delivered",
                    deliveredAt,
                    ...(shouldMarkPaid ? { paidAt: deliveredAt } : {}),
                },
                select: {
                    id: true,
                    orderCode: true,
                    status: true,
                    deliveredAt: true,
                },
            });

            return {
                reused: false,
                shipment: updatedShipment,
                order: updatedOrder,
            };
        },
        {
            isolationLevel: "ReadCommitted",
            maxWait: 5000,
            timeout: 10000,
        },
    );

    return {
        reused: result.reused,
        shipment: {
            id: result.shipment.id.toString(),
            trackingCode: result.shipment.trackingCode,
            status: result.shipment.status,
            deliveredAt:
                result.shipment.deliveredAt?.toISOString() ?? null,
            proofImageUrl: result.shipment.proofImageUrl,
        },
        order: {
            id: result.order.id.toString(),
            orderCode: result.order.orderCode,
            status: result.order.status,
            deliveredAt:
                result.order.deliveredAt?.toISOString() ?? null,
        },
    };
}