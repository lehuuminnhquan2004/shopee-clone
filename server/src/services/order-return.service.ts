import { prisma } from "../lib/prisma.js";
import type { Prisma } from "../generated/prisma/client.js";
import { AUTO_COMPLETE_AFTER_MS } from "./order-completion.service.js";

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
        },
    });
}

export async function requestOrderReturn(input: {
    orderId: bigint;
    buyerId: bigint;
    reason: string;
}) {
    return prisma.$transaction(async (tx) => {
        const order = await lockReturnOrder(tx, input.orderId, input.buyerId);
        const existing = order.orderReturn;

        if (existing) {
            if (existing.status === "rejected") {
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
                reused: true,
            };
        }

        if (
            order.status !== "delivered" ||
            order.deliveredAt === null ||
            order.paidAt === null ||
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
            data: { orderId: order.id, reason: input.reason },
        });

        await tx.order.update({
            where: { id: order.id },
            data: { status: "return_refund" },
        });

        return {
            orderId: order.id.toString(),
            returnId: orderReturn.id.toString(),
            status: orderReturn.status,
            reused: false,
        };
    }, { isolationLevel: "ReadCommitted" });
}