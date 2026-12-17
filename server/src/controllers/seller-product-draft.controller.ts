import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { getDraftImageKey, sellerDraftWhere } from "../services/seller-product.service.js";
import { parseProductId } from "../validators/product-id.validator.js";

const PAGE_SIZE = 20;

export async function getSellerDrafts(req: Request, res: Response): Promise<void> {
    const shopId: bigint = res.locals.shopId;
    const before = parseProductId(req.query.before);
    if (req.query.before !== undefined && before === null) {
        res.status(400).json({ message: "Mốc phân trang không hợp lệ." });
        return;
    }

    const products = await prisma.product.findMany({
        where: { ...sellerDraftWhere(shopId), ...(before === null ? {} : { id: { lt: before } }) },
        orderBy: { id: "desc" },
        take: PAGE_SIZE + 1,
        select: {
            id: true, name: true, status: true, updatedAt: true, minPrice: true, maxPrice: true,
            images: { take: 1, orderBy: [{ position: "asc" }, { id: "asc" }], select: { url: true } },
        },
    });
    const page = products.slice(0, PAGE_SIZE);
    res.json({
        items: page.map(({ id, minPrice, maxPrice, images, ...product }) => ({
            ...product, id: id.toString(), minPrice: minPrice.toString(),
            maxPrice: maxPrice.toString(), imageUrl: images[0]?.url ?? null,
        })),
        nextBefore: products.length > PAGE_SIZE ? page.at(-1)?.id.toString() ?? null : null,
    });
}

export async function getSellerDraft(req: Request, res: Response): Promise<void> {
    const shopId: bigint = res.locals.shopId;
    const id = parseProductId(req.params.productId);
    if (id === null) {
        res.status(400).json({ message: "ID sản phẩm không hợp lệ." });
        return;
    }

    const draft = await prisma.product.findFirst({
        where: { ...sellerDraftWhere(shopId), id },
        select: {
            id: true, name: true, description: true, conditionType: true, updatedAt: true,
            weightGram: true, lengthCm: true, widthCm: true, heightCm: true,
            category: { select: { id: true, name: true } },
            images: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { url: true } },
            tiers: {
                orderBy: { position: "asc" },
                select: {
                    name: true,
                    options: {
                        orderBy: [{ position: "asc" }, { id: "asc" }],
                        select: { id: true, value: true, imageUrl: true },
                    },
                },
            },
            models: {
                orderBy: { id: "asc" },
                select: {
                    price: true, sku: true, gtin: true, optionKey: true,
                    inventory: { select: { stock: true } },
                },
            },
        },
    });
    if (!draft) {
        res.status(404).json({ message: "Không tìm thấy bản nháp." });
        return;
    }

    const { category, images, tiers, models, ...product } = draft;
    const toImage = (url: string | null) => {
        const key = getDraftImageKey(url, shopId);
        return key && url ? { key, url } : null;
    };

    res.json({
        ...product,
        id: draft.id.toString(),
        categoryId: category.id.toString(),
        categoryName: category.name,
        images: images.flatMap(({ url }) => {
            const image = toImage(url);
            return image ? [image] : [];
        }),
        tiers: tiers.map((tier) => ({
            name: tier.name,
            options: tier.options.map((option) => ({
                value: option.value,
                image: toImage(option.imageUrl),
            })),
        })),
        models: models.map(({ price, sku, gtin, optionKey, inventory }) => {
            const optionIds = optionKey.split("-");
            return {
                optionIndexes: tiers.map((tier, tierIndex) =>
                    tier.options.findIndex((option) => option.id.toString() === optionIds[tierIndex]),
                ),
                price: price.toString(),
                stock: String(inventory?.stock ?? 0),
                sku: sku ?? "",
                gtin: gtin ?? "",
            };
        }),
    });
}

export async function deleteSellerDraft(req: Request, res: Response): Promise<void> {
    const shopId: bigint = res.locals.shopId;
    const id = parseProductId(req.params.productId);
    if (id === null) {
        res.status(400).json({ message: "ID sản phẩm không hợp lệ." });
        return;
    }

    const result = await prisma.product.updateMany({
        where: { ...sellerDraftWhere(shopId), id, shop: { status: "active" } },
        data: { status: "deleted", deletedAt: new Date() },
    });
    if (result.count === 0) {
        res.status(409).json({ message: "Sản phẩm không còn là bản nháp có thể xóa." });
        return;
    }
    res.status(204).end();
}
