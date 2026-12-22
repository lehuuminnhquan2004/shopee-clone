import type { Request, Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import {
    createProductReview,
    ReviewError,
} from "../services/product-review.service.js";

export async function createOrderItemReview(
    req: Request,
    res: Response,
): Promise<void> {
    const buyer = req.authUser
    if (!buyer) {
        res.status(401).json({
            code: "UNAUTHORIZED",
            message: "Vui lòng đăng nhập.",
        });
        return;
    }

    const rating: unknown = req.body?.rating
    const rawComment: unknown = req.body?.comment

    if (
        typeof rating !== "number" ||
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
    ) {
        res.status(400).json({
            code: "INVALID_REVIEW_RATING",
            message: "Số sao phải là số nguyên từ 1 đến 5.",
        });
        return;
    }

    if (rawComment !== undefined && typeof rawComment !== "string") {
        res.status(400).json({
            code: "INVALID_REVIEW_COMMENT",
            message: "Bình luận phải là văn bản.",
        });
        return;
    }

    const comment = rawComment?.trim() || null;

    if (comment !== null && comment.length > 1000) {
        res.status(400).json({
            code: "REVIEW_COMMENT_TOO_LONG",
            message: "Bình luận tối đa 1.000 ký tự.",
        });
        return;
    }

    try {
        const { review, product } = await createProductReview({
            orderItemId: res.locals.orderItemId,
            buyerId: buyer.id,
            rating,
            comment,
        })

        res.status(201).json({
            review: {
                id: review.id.toString(),
                orderItemId: review.orderItemId.toString(),
                rating: review.rating,
                comment: review.comment,
                createdAt: review.createdAt.toISOString(),
            },
            product: {
                ratingAvg: product.ratingAvg.toFixed(2),
                ratingCount: product.ratingCount,
            },
        });
    } catch (error) {
        if (error instanceof ReviewError) {
            res.status(error.status).json({
                code: error.code,
                message: error.message,
            });
            return;
        }

        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {
            res.status(409).json({
                code: "ORDER_ITEM_ALREADY_REVIEWED",
                message: "Bạn đã đánh giá dòng sản phẩm này.",
            });
            return;
        }

        console.error("Create order item review failed:", error);
        res.status(500).json({
            code: "CREATE_REVIEW_FAILED",
            message: "Không thể lưu đánh giá. Vui lòng thử lại.",
        });
    }
}