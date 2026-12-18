import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { toPublicUrl } from "../lib/uploadUrl.js";
import type { Prisma } from "../generated/prisma/client.js";
import type {
    CreateSellerProductInput,
} from "../validators/seller-product.validator.js";
import { normalizeSearchText } from "../lib/searchText.js";

export class SellerProductError extends Error {
    constructor(
        public readonly status: number,
        public readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = "SellerProductError";
    }
}

export function sellerDraftWhere(shopId: bigint): Prisma.ProductWhereInput {
    return { shopId, deletedAt: null, status: { in: ["draft", "rejected"] } };
}

export function getDraftImageKey(url: string | null, shopId: bigint): string | null {
    const key = url?.match(/(?:^|\/)(shops\/[1-9]\d*\/products\/[0-9a-f-]{36}\.webp)$/)?.[1];
    return key?.startsWith(`shops/${shopId}/products/`) ? key : null;
}

export async function createSellerProduct(
    shopId: bigint,
    ownerId: bigint,
    input: CreateSellerProductInput,
    draft?: { id: bigint; updatedAt: Date },
) {
    return prisma.$transaction(async (tx) => {
        const shops = await tx.$queryRaw<{ id: bigint }[]>`
            SELECT "id"
            FROM "shops"
            WHERE "id" = ${shopId}
              AND "owner_id" = ${ownerId}
              AND "status" = 'active'
            FOR SHARE
        `;

        if (shops.length === 0) {
            throw new SellerProductError(
                403,
                "ACTIVE_SHOP_REQUIRED",
                "Bạn cần có shop đang hoạt động để tạo sản phẩm.",
            );
        }

        const categories = await tx.$queryRaw<{ id: bigint }[]>`
            SELECT "id"
            FROM "categories"
            WHERE "id" = ${input.categoryId}
              AND "is_leaf" = TRUE
              AND "is_active" = TRUE
            FOR SHARE
        `;

        if (categories.length === 0) {
            throw new SellerProductError(
                400,
                "INVALID_PRODUCT_CATEGORY",
                "Vui lòng chọn danh mục lá đang hoạt động.",
            );
        }

        const prices = input.models.map((model) => model.price);
        const productData = {
            categoryId: input.categoryId,
            name: input.name,
            searchText: normalizeSearchText(input.name),
            description: input.description,
            conditionType: input.conditionType,
            weightGram: input.weightGram,
            lengthCm: input.lengthCm,
            widthCm: input.widthCm,
            heightCm: input.heightCm,
            hasVariants: input.tiers.length > 0,
            minPrice: prices.reduce((min, price) => price < min ? price : min),
            maxPrice: prices.reduce((max, price) => price > max ? price : max),
            totalStock: input.models.reduce((sum, model) => sum + model.stock, 0),
        };
        const productSelect = { id: true, slug: true, status: true } as const;
        const retainedImages = new Map<string, string>();
        let product;

        if (draft) {
            // Cập nhật có điều kiện cũng khóa dòng trước khi thay các biến thể.
            const updated = await tx.product.updateMany({
                where: {
                    ...sellerDraftWhere(shopId),
                    id: draft.id,
                    updatedAt: draft.updatedAt,
                    orderItems: { none: {} },
                    models: { none: { OR: [
                        { cartItems: { some: {} } },
                        { orderItems: { some: {} } },
                    ] } },
                },
                data: { ...productData, status: "draft" },
            });

            if (updated.count !== 1) {
                throw new SellerProductError(
                    409, "DRAFT_NOT_EDITABLE", "Bản nháp đã thay đổi hoặc không còn sửa được.",
                );
            }

            const existing = await tx.product.findUniqueOrThrow({
                where: { id: draft.id },
                select: {
                    ...productSelect,
                    images: { select: { url: true } },
                    tiers: { select: { options: { select: { imageUrl: true } } } },
                },
            });
            product = existing;

            const urls = [
                ...existing.images.map((image) => image.url),
                ...existing.tiers.flatMap((tier) => tier.options.map((option) => option.imageUrl)),
            ];
            for (const url of urls) {
                const key = getDraftImageKey(url, shopId);
                if (key && url) retainedImages.set(key, url);
            }

            await tx.productModel.deleteMany({ where: { productId: draft.id } });
            await tx.productTier.deleteMany({ where: { productId: draft.id } });
            await tx.productImage.deleteMany({ where: { productId: draft.id } });
        } else {
            product = await tx.product.create({
                data: { ...productData, shopId, slug: `sp-${randomUUID()}`, status: "draft" },
                select: productSelect,
            });
        }

        const optionImageKeys = input.tiers
            .flatMap((tier) => tier.optionImageKeys)
            .filter((key): key is string => key !== null);
        const newImageKeys = [...input.imageKeys, ...optionImageKeys]
            .filter((key) => !retainedImages.has(key));

        const claimedImages = await tx.productImageUpload.updateMany({
            where: {
                key: { in: newImageKeys },
                shopId,
                usedAt: null,
            },
            data: { usedAt: new Date() },
        });

        if (claimedImages.count !== newImageKeys.length) {
            throw new SellerProductError(
                400,
                "INVALID_PRODUCT_IMAGES",
                "Có ảnh không thuộc shop, không tồn tại hoặc đã được sử dụng.",
            );
        }

        const imageUrl = (key: string) => retainedImages.get(key) ?? toPublicUrl(key) ?? key;
        await tx.productImage.createMany({
            data: input.imageKeys.map((key, position) => ({
                productId: product.id,
                url: imageUrl(key),
                position,
            })),
        });

        const optionsByTier: { id: bigint; value: string }[][] = [];

        for (const [position, tier] of input.tiers.entries()) {
            const createdTier = await tx.productTier.create({
                data: {
                    productId: product.id,
                    name: tier.name,
                    position: position + 1,
                    options: {
                        create: tier.options.map((value, optionPosition) => {
                            const key = tier.optionImageKeys[optionPosition];
                            return { value, position: optionPosition, imageUrl: key ? imageUrl(key) : null };
                        }),
                    },
                },
                select: {
                    options: {
                        orderBy: { position: "asc" },
                        select: { id: true, value: true },
                    },
                },
            });

            optionsByTier.push(createdTier.options);
        }

        for (const model of input.models) {
            const selectedOptions = model.optionIndexes.map((optionIndex, tierIndex) => {
                const option = optionsByTier[tierIndex]?.[optionIndex];

                if (!option) {
                    throw new Error("Không tìm thấy lựa chọn phân loại đã tạo.");
                }

                return option;
            });

            const optionIds = selectedOptions.map((option) => option.id);
            const modelName = selectedOptions.map((option) => option.value).join(" / ");

            await tx.productModel.create({
                data: {
                    productId: product.id,
                    shopId,
                    sku: model.sku,
                    gtin: model.gtin,
                    name: modelName || null,
                    optionKey: optionIds.join("-"),
                    originalPrice: model.price,
                    price: model.price,
                    tierOptions: {
                        create: optionIds.map((tierOptionId) => ({
                            option: { connect: { id: tierOptionId } },
                        })).map(({ option }) => ({ tierOption: option })),
                    },
                    inventory: {
                        create: { stock: model.stock, reservedStock: 0 },
                    },
                },
            });
        }

        return {
            id: product.id.toString(),
            slug: product.slug,
            status: product.status,
        };
    });
}
