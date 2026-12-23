import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { authRouter } from "../routes/auth.route.js";

type CreateReviewInput = {
    buyerId: bigint;
    orderItemId: bigint;
    rating: number;
    comment?: string | null;
    imageKeys?: string[],
}

export class ReviewError extends Error {
    constructor(
        public readonly status: number,
        public readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = "ReviewError";
    }
}

export async function getReviewableOrderItem(
    db: Pick<Prisma.TransactionClient, "orderItem">,
    buyerId: bigint,
    orderItemId: bigint,
) {
    const item = await db.orderItem.findFirst({
        where: {
            id: orderItemId,
            order: { userId: buyerId }
        }, select: {
            id: true,
            productId: true,
            order: { select: { status: true } }
        }
    })

    if (!item) {
        throw new ReviewError(
            404,
            "ORDER_ITEM_NOT_FOUND",
            "Không tìm thấy sản phẩm trong đơn"
        )
    }
    if (item.order.status !== "completed") {
        throw new ReviewError(
            409,
            "ORDER_NOT_COMPLETED",
            "Bạn chỉ có thể đánh giá sau khi đơn hoàn thành.",
        );
    }

    const productId = item.productId
    if (productId === null) {
        throw new ReviewError(
            409,
            "PRODUCT_UNAVAILABLE",
            "Sản phẩm không còn tồn tại.",
        );
    }
    return { id: item.id, productId };
}

export async function createProductReview(input: CreateReviewInput) {
    const { buyerId, orderItemId, rating, comment } = input

    return prisma.$transaction(async (tx) => {
        const item = await getReviewableOrderItem(tx, buyerId, orderItemId);
        const productId = item.productId;

        const lockedProducts = await tx.$queryRaw<{ id: bigint }[]>`
            SELECT "id"
            FROM "products"
            WHERE "id"=${productId}
            FOR UPDATE
        `;

        if (lockedProducts.length === 0) {
            throw new ReviewError(
                409,
                "PRODUCT_UNAVAILABLE",
                "Sản phẩm không còn tồn tại.",
            )
        }

        const review = await tx.productReview.create({
            data: {
                orderItemId: item.id,
                productId,
                rating,
                comment,
                imageKeys: input.imageKeys ?? [],
            }
        })

        await tx.orderItem.update({
            where: { id: item.id },
            data: { isReviewed: true },
        })

        const stats = await tx.productReview.aggregate({
            where: { productId: productId },
            _avg: { rating: true },
            _count: { rating: true },
        })

        const product = await tx.product.update({
            where: { id: productId },
            data: {
                ratingAvg: stats._avg.rating ?? 0,
                ratingCount: stats._count.rating,
            },
            select: {
                ratingAvg: true,
                ratingCount: true,
            },
        });

        return { review, product };
    }, { isolationLevel: "ReadCommitted" });
}