import { OrderStatus } from "../generated/prisma/enums.js";
import { prisma } from "../lib/prisma.js";

type ListBuyerOrdersInput = {
    userId: bigint;
    page: number;
    limit: number;
    status?: OrderStatus;
};

export async function listBuyerOrders({
    userId,
    page,
    limit,
    status,
}: ListBuyerOrdersInput) {
    const rows = await prisma.order.findMany({
        where: {
            userId,
            ...(status === undefined ? {} : { status }),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit + 1,
        select: {
            id: true,
            orderCode: true,
            status: true,
            totalAmount: true,
            createdAt: true,
            deliveredAt: true,
            completedAt: true,
            paidAt: true,
            checkout: {
                select: { paymentMethod: true, paymentStatus: true },
            },
            shop: {
                select: { name: true },
            },
            items: {
                orderBy: { id: "asc" },
                select: {
                    id: true,
                    productName: true,
                    modelName: true,
                    imageUrl: true,
                    quantity: true,
                    unitPrice: true,
                    modelId: true,
                    isReviewed: true,
                    productId: true,
                },
            },
            
        },
    });

    return {
        orders: rows.slice(0, limit).map((order) => ({
            id: order.id.toString(),
            orderCode: order.orderCode,
            status: order.status,
            shopName: order.shop.name,
            totalAmount: order.totalAmount.toString(),
            createdAt: order.createdAt.toISOString(),
            deliveredAt: order.deliveredAt?.toISOString() ?? null,
            completedAt: order.completedAt?.toISOString() ?? null,
            items: order.items.map((item) => ({
                id: item.id.toString(),
                productName: item.productName,
                modelName: item.modelName,
                imageUrl: item.imageUrl,
                quantity: item.quantity,
                unitPrice: item.unitPrice.toString(),
                modelId: item.modelId?.toString() ?? null,
                isReviewed: item.isReviewed,
                canReview: order.status === "completed" &&
                    !item.isReviewed &&
                    item.productId !== null,
            })),
            canCancel:
                order.status === "pending_confirm" &&
                order.checkout.paymentMethod === "cod" &&
                order.checkout.paymentStatus === "unpaid" &&
                order.paidAt === null,

        })),
        pagination: {
            page,
            limit,
            hasNextPage: rows.length > limit,
        },
    };
}