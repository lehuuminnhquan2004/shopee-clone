import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { toPublicUrl } from "../lib/uploadUrl.js";
import type {
    CreateSellerProductInput,
} from "../validators/seller-product.validator.js";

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

export async function createSellerProduct(
    shopId: bigint,
    ownerId: bigint,
    input: CreateSellerProductInput,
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

        const optionImageKeys = input.tiers
            .flatMap((tier) => tier.optionImageKeys)
            .filter((key): key is string => key !== null);
        const allImageKeys = [...input.imageKeys, ...optionImageKeys];

        const claimedImages = await tx.productImageUpload.updateMany({
            where: {
                key: { in: allImageKeys },
                shopId,
                usedAt: null,
            },
            data: { usedAt: new Date() },
        });

        if (claimedImages.count !== allImageKeys.length) {
            throw new SellerProductError(
                400,
                "INVALID_PRODUCT_IMAGES",
                "Có ảnh không thuộc shop, không tồn tại hoặc đã được sử dụng.",
            );
        }

        // Validator bảo đảm danh sách model có ít nhất một phần tử.
        const prices = input.models.map((model) => model.price);
        const minPrice = prices.reduce((min, price) => price < min ? price : min);
        const maxPrice = prices.reduce((max, price) => price > max ? price : max);
        const totalStock = input.models.reduce((sum, model) => sum + model.stock, 0);

        const product = await tx.product.create({
            data: {
                shopId,
                categoryId: input.categoryId,
                name: input.name,
                slug: `sp-${randomUUID()}`,
                description: input.description,
                conditionType: input.conditionType,
                weightGram: input.weightGram,
                lengthCm: input.lengthCm,
                widthCm: input.widthCm,
                heightCm: input.heightCm,
                hasVariants: input.tiers.length > 0,
                status: "draft",
                minPrice,
                maxPrice,
                totalStock,
                images: {
                    create: input.imageKeys.map((key, position) => ({
                        // Validator đã bảo đảm key là chuỗi không rỗng.
                        url: toPublicUrl(key) ?? key,
                        position,
                    })),
                },
            },
            select: { id: true, slug: true, status: true },
        });

        const optionsByTier: { id: bigint; value: string }[][] = [];

        for (const [position, tier] of input.tiers.entries()) {
            const createdTier = await tx.productTier.create({
                data: {
                    productId: product.id,
                    name: tier.name,
                    position: position + 1,
                    options: {
                        create: tier.options.map((value, optionPosition) => ({
                            value,
                            position: optionPosition,
                            imageUrl: toPublicUrl(tier.optionImageKeys[optionPosition] ?? null),
                        })),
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
