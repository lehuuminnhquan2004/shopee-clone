import { prisma } from "../lib/prisma.js";

export const AUTO_COMPLETE_AFTER_MS = 72 * 60 * 60 * 1000;
const PLATFORM_FEE_RATE_BPS = 500;

type CompleteOrderInput =
    | { orderId: bigint; source: "buyer"; buyerId: bigint }
    | { orderId: bigint; source: "system" };

export class OrderCompletionError extends Error {
    constructor(
        public readonly status: number,
        public readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = "OrderCompletionError";
    }
}

export async function completeOrder(input: CompleteOrderInput) {
    return prisma.$transaction(
        async (tx) => {
            // Khóa đơn trước khi đọc trạng thái và bản ghi tất toán.
            const lockedOrders = await tx.$queryRaw<{ id: bigint }[]>`
                SELECT "id"
                FROM "orders"
                WHERE "id" = ${input.orderId}
                FOR UPDATE
            `;

            if (lockedOrders.length === 0) {
                throw new OrderCompletionError(
                    404,
                    "ORDER_NOT_FOUND",
                    "Không tìm thấy đơn hàng.",
                );
            }

            const order = await tx.order.findUniqueOrThrow({
                where: { id: input.orderId },
                select: {
                    id: true,
                    userId: true,
                    shopId: true,
                    status: true,
                    paidAt: true,
                    deliveredAt: true,
                    completedAt: true,
                    subtotal: true,
                    shopVoucherDiscount: true,
                    settlement: { select: { id: true } },
                },
            });

            // Kiểm tra chủ đơn trước cả khi trả kết quả của lần gọi trước.
            if (input.source === "buyer" && order.userId !== input.buyerId) {
                throw new OrderCompletionError(
                    404,
                    "ORDER_NOT_FOUND",
                    "Không tìm thấy đơn hàng.",
                );
            }

            if (order.status === "completed" || order.settlement !== null) {
                if (
                    order.status === "completed" &&
                    order.completedAt !== null &&
                    order.settlement !== null
                ) {
                    return {
                        orderId: order.id.toString(),
                        status: "completed" as const,
                        completedAt: order.completedAt.toISOString(),
                        reused: true,
                    };
                }

                throw new OrderCompletionError(
                    409,
                    "ORDER_SETTLEMENT_INCONSISTENT",
                    "Trạng thái đơn và bản ghi tất toán không khớp.",
                );
            }

            if (order.status !== "delivered" || order.deliveredAt === null) {
                throw new OrderCompletionError(
                    409,
                    "ORDER_NOT_DELIVERED",
                    "Đơn hàng chưa đủ điều kiện hoàn thành.",
                );
            }

            if (order.paidAt === null) {
                throw new OrderCompletionError(
                    409,
                    "ORDER_NOT_PAID",
                    "Đơn hàng chưa được ghi nhận thanh toán.",
                );
            }

            const now = new Date();

            if (
                input.source === "system" &&
                now.getTime() - order.deliveredAt.getTime() <
                AUTO_COMPLETE_AFTER_MS
            ) {
                throw new OrderCompletionError(
                    409,
                    "ORDER_AUTO_COMPLETE_TOO_EARLY",
                    "Đơn hàng chưa đủ 72 giờ kể từ khi giao thành công.",
                );
            }

            const grossAmount = order.subtotal - order.shopVoucherDiscount;

            if (grossAmount < 0n) {
                throw new OrderCompletionError(
                    409,
                    "INVALID_SETTLEMENT_AMOUNT",
                    "Số tiền tất toán của đơn không hợp lệ.",
                );
            }

            const platformFee =
                (grossAmount * BigInt(PLATFORM_FEE_RATE_BPS)) / 10_000n;
            const netAmount = grossAmount - platformFee;

            await tx.orderSettlement.create({
                data: {
                    orderId: order.id,
                    shopId: order.shopId,
                    grossAmount,
                    feeRateBps: PLATFORM_FEE_RATE_BPS,
                    platformFee,
                    netAmount,
                    source: input.source,
                    settledAt: now,
                },
            });

            await tx.shopWallet.upsert({
                where: { shopId: order.shopId },
                create: {
                    shopId: order.shopId,
                    balance: netAmount,
                },
                update: {
                    balance: { increment: netAmount },
                },
            });

            await tx.order.update({
                where: { id: order.id },
                data: {
                    status: "completed",
                    completedAt: now,
                },
            });

            //tính số sản phẩm mỗi loại hàng để thêm vào lượt bán
            const soldByProduct = await tx.orderItem.groupBy({
                by: ["productId"],
                where: {
                    orderId: order.id,
                    productId: { not: null },
                },
                _sum: {
                    quantity: true,
                },
                orderBy: {
                    productId: "asc",
                },
            });

            for (const item of soldByProduct) {
                const productId = item.productId;
                const quantity = item._sum.quantity;

                if (productId === null || quantity === null) continue;

                await tx.product.updateMany({
                    where: { id: productId },
                    data: {
                        soldCount: { increment: quantity },
                    },
                });
            }

            return {
                orderId: order.id.toString(),
                status: "completed" as const,
                completedAt: now.toISOString(),
                reused: false,
            };
        },
        { isolationLevel: "ReadCommitted" },
    );
}

