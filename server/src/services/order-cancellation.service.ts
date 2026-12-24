import { prisma } from "../lib/prisma.js";

type CancelBuyerOrderInput = {
    orderId: bigint;
    buyerId: bigint;
    reason: string;
};

export class OrderCancellationError extends Error {
    constructor(
        public readonly status: number,
        public readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = "OrderCancellationError";
    }
}

export async function cancelBuyerOrder(input: CancelBuyerOrderInput) {
    const { orderId, buyerId, reason } = input

    return prisma.$transaction(async (tx) => {
        const [lockedOrder] = await tx.$queryRaw<{ id: bigint }[]>`
            SELECT "id"
            FROM "orders"
            WHERE "id" = ${orderId} AND "user_id"=${buyerId}
            FOR UPDATE
        `;

        if (!lockedOrder) {
            throw new OrderCancellationError(
                404,
                "ORDER_NOT_FOUND",
                "Không tìm thấy đơn hàng"
            )
        }

        const order = await tx.order.findUniqueOrThrow({
            where: { id: lockedOrder.id },
            select: {
                id: true,
                orderCode: true,
                status: true,
                cancelledBy: true,
                cancelledAt: true,
                cancelReason: true,
                paidAt: true,
                checkout: {
                    select: { paymentMethod: true, paymentStatus: true },
                },
                items: {
                    select: { modelId: true, quantity: true },
                },
            },
        })

        if (
            order.status === "cancelled" &&
            order.cancelledBy === "buyer" &&
            order.cancelledAt !== null
        ) {
            return {
                orderId: order.id.toString(),
                orderCode: order.orderCode,
                status: "cancelled" as const,
                cancelledAt: order.cancelledAt.toISOString(),
                cancelReason: order.cancelReason,
                reused: true,
            };
        }

        if (order.status !== "pending_confirm") {
            throw new OrderCancellationError(
                409,
                "ORDER_CANCEL_CONFLICT",
                "Bạn chỉ có thể hủy đơn đang chờ xác nhận.",
            );
        }

        if (
            order.checkout.paymentMethod !== "cod" ||
            order.checkout.paymentStatus !== "unpaid" ||
            order.paidAt !== null
        ) {
            throw new OrderCancellationError(
                409,
                "ORDER_PAYMENT_NOT_SUPPORTED",
                "Hiện chỉ hỗ trợ hủy đơn COD chưa thanh toán.",
            );
        }

        if (order.items.length === 0) {
            throw new OrderCancellationError(
                409, "ORDER_ITEMS_MISSING", "Đơn hàng thiếu thông tin sản phẩm.",
            );
        }

        const quantityByModel = new Map<bigint, number>();

        for (const item of order.items) {
            if (item.modelId === null || item.quantity <= 0) {
                throw new OrderCancellationError(
                    409,
                    "ORDER_ITEM_STOCK_INVALID",
                    "Không xác định được số lượng giữ hàng của đơn.",
                )
            }
            const currentQuantity = quantityByModel.get(item.modelId) ?? 0
            quantityByModel.set(item.modelId, currentQuantity + item.quantity)
        }

        const sortedModels = [...quantityByModel.entries()].sort(
            ([a], [b]) => a < b ? -1 : a > b ? 1 : 0
        )

        for (const [modelId, quantity] of sortedModels) {
            const { count } = await tx.inventory.updateMany({
                where: {
                    modelId,
                    reservedStock: { gte: quantity }
                }, data: {
                    reservedStock: { decrement: quantity },
                }
            })

            if (count !== 1) {
                throw new OrderCancellationError(
                    409,
                    "ORDER_CANCEL_STOCK_CONFLICT",
                    "Số lượng giữ hàng không khớp. Không thể hủy đơn.",
                );
            }
        }

        const cancelledAt = new Date();

        await tx.order.update({
            where: { id: order.id },
            data: {
                status: "cancelled",
                cancelledBy: "buyer",
                cancelReason: reason,
                cancelledAt,
            },
        });

        return {
            orderId: order.id.toString(),
            orderCode: order.orderCode,
            status: "cancelled" as const,
            cancelledAt: cancelledAt.toISOString(),
            cancelReason: reason,
            reused: false,
        };


    }, { isolationLevel: "ReadCommitted" });

}