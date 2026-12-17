import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { parseProductId } from "../validators/product-id.validator.js";

export async function getPendingProducts(
    _req: Request,
    res: Response,
): Promise<void> {
    try {
        const products = await prisma.product.findMany({
            where: { status: "pending_review", deletedAt: null },
            orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
            take: 30,
            select: {
                id: true,
                name: true,
                description: true,
                minPrice: true,
                maxPrice: true,
                shop: { select: { name: true } },
                category: { select: { name: true } },
                images: {
                    orderBy: [{ position: "asc" }, { id: "asc" }],
                    select: { id: true, url: true },
                },
                tiers: {
                    orderBy: { position: "asc" },
                    select: {
                        name: true,
                        options: {
                            where: { imageUrl: { not: null } },
                            orderBy: [{ position: "asc" }, { id: "asc" }],
                            select: { id: true, value: true, imageUrl: true },
                        },
                    },
                },
            },
        });

        res.json(products.map((product) => ({
            id: product.id.toString(),
            name: product.name,
            description: product.description,
            minPrice: product.minPrice.toString(),
            maxPrice: product.maxPrice.toString(),
            shopName: product.shop.name,
            categoryName: product.category.name,
            images: product.images.map((image) => ({
                id: image.id.toString(),
                url: image.url,
            })),
            optionImages: product.tiers.flatMap((tier) =>
                tier.options.flatMap((option) =>
                    option.imageUrl === null
                        ? []
                        : [{
                            id: option.id.toString(),
                            tierName: tier.name,
                            optionName: option.value,
                            url: option.imageUrl,
                        }],
                ),
            ),
        })));
    } catch (error) {
        console.error("Load pending products failed:", error);
        res.status(500).json({ message: "Không thể tải sản phẩm chờ duyệt." });
    }
}

function reviewProduct(nextStatus: "active" | "rejected") {
    return async (req: Request, res: Response): Promise<void> => {
        const productId = parseProductId(req.params.productId);

        if (productId === null) {
            res.status(400).json({ message: "ID sản phẩm không hợp lệ." });
            return;
        }

        try {
            const result = await prisma.product.updateMany({
                where: {
                    id: productId,
                    status: "pending_review",
                    deletedAt: null,
                    ...(nextStatus === "active" ? {
                        shop: { status: "active" },
                        category: { isActive: true, isLeaf: true },
                    } : {}),
                },
                data: { status: nextStatus },
            });

            if (result.count === 0) {
                res.status(409).json({
                    code: "PRODUCT_NOT_REVIEWABLE",
                    message: "Sản phẩm không còn đủ điều kiện cho thao tác này.",
                });
                return;
            }

            res.json({ id: productId.toString(), status: nextStatus });
        } catch (error) {
            console.error("Review product failed:", error);
            res.status(500).json({ message: "Không thể cập nhật kết quả duyệt." });
        }
    };
}

export const approveProduct = reviewProduct("active");
export const rejectProduct = reviewProduct("rejected");