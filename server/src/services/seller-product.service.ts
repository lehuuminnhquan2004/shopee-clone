import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { toPublicUrl } from "../lib/uploadUrl.js";
import type { Prisma, ProductStatus } from "../generated/prisma/client.js";
import type {
    CreateSellerProductInput,
    UpdateSellerModelCommerceInput,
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
                    models: {
                        none: {
                            OR: [
                                { cartItems: { some: {} } },
                                { orderItems: { some: {} } },
                            ]
                        }
                    },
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


export async function listSellerProducts(
    shopId: bigint,
    page: number,
    limit: number,
    status?: Exclude<ProductStatus, "deleted">,
) {
    const rows = await prisma.product.findMany({
        where: {
            shopId,
            deletedAt: null,
            status: status ?? { not: "deleted" },
        },
        orderBy: { id: "desc" },
        skip: (page - 1) * limit,
        take: limit + 1,
        select: {
            id: true,
            name: true,
            status: true,
            minPrice: true,
            maxPrice: true,
            soldCount: true,
            updatedAt: true,
            images: {
                take: 1,
                orderBy: [{ position: "asc" }, { id: "asc" }],
                select: { url: true },
            },
            models: {
                where: { status: "active" },
                select: {
                    inventory: {
                        select: {
                            stock: true,
                            reservedStock: true,
                        },
                    },
                },
            },
        },
    });

    const products = rows.slice(0, limit);

    return {
        products: products.map(({ images, models, ...product }) => {
            const availableStock = models.reduce((sum, { inventory }) => {
                if (!inventory) return sum;

                return sum + Math.max(0, inventory.stock - inventory.reservedStock);
            }, 0);

            return {
                ...product,
                id: product.id.toString(),
                minPrice: product.minPrice.toString(),
                maxPrice: product.maxPrice.toString(),
                imageUrl: images[0]?.url ?? null,
                availableStock,
            };
        }),
        pagination: {
            page,
            limit,
            hasNextPage: rows.length > limit && page < 1000,
        },
    };
}

export async function getSellerProductDetail(shopId: bigint, productId: bigint) {
    const product = await prisma.product.findFirst({
        where: { id: productId, shopId, deletedAt: null, status: { not: "deleted" } },
        select: {
            id: true,
            name: true,
            description: true,
            status: true,
            updatedAt: true,
            category: { select: { id: true, name: true } },
            images: {
                orderBy: [{ position: "asc" }, { id: "asc" }],
                select: { id: true, url: true, position: true },
            },
            models: {
                orderBy: { id: "asc" },
                select: {
                    id: true,
                    sku: true,
                    name: true,
                    price: true,
                    status: true,
                    inventory: { select: { stock: true, reservedStock: true } },
                    originalPrice: true,
                    gtin: true,
                },
            },
            conditionType: true,
            weightGram: true,
            lengthCm: true,
            widthCm: true,
            heightCm: true,
            createdAt: true,
        },
    });


    if (!product) return null;

    const images = product.images.map((image) => ({
        id: image.id.toString(),
        url: toPublicUrl(image.url) ?? image.url,
        position: image.position,
        key: getDraftImageKey(image.url, shopId),
    }));

    const imageKeys = images.flatMap(({ key }) => key === null ? [] : [key]);

    return {
        ...product,
        lengthCm: product.lengthCm?.toString() ?? null,
        widthCm: product.widthCm?.toString() ?? null,
        heightCm: product.heightCm?.toString() ?? null,
        createdAt: product.createdAt.toISOString(),
        id: product.id.toString(),
        category: product.category && {
            ...product.category,
            id: product.category.id.toString(),
        },
        images,
        imageKeys,
        models: product.models.map(({ inventory, ...model }) => ({
            ...model,
            originalPrice: model.originalPrice.toString(),
            id: model.id.toString(),
            price: model.price.toString(),
            stock: inventory?.stock ?? 0,
            reservedStock: inventory?.reservedStock ?? 0,
        })),
    };
}

export type SellerProductTarget = {
    productId: bigint;
    shopId: bigint;
    ownerId: bigint;
};

export type SellerProductVisibilityAction = "hide" | "show";

export function ownedProductWhere({
    productId,
    shopId,
    ownerId,
}: SellerProductTarget): Prisma.ProductWhereInput {
    return {
        id: productId,
        shopId,
        shop: { ownerId },
        deletedAt: null,
        status: { not: "deleted" },
    };
}

export async function setSellerProductVisibility(
    target: SellerProductTarget,
    action: SellerProductVisibilityAction,
) {
    const fromStatus = action === "hide" ? "active" : "hidden";
    const toStatus = action === "hide" ? "hidden" : "active";

    return prisma.$transaction(async (tx) => {
        const currentStatus = await lockSellerProductForModelEdit(tx, target);

        if (currentStatus !== fromStatus) {
            throw new SellerProductError(
                409,
                "PRODUCT_VISIBILITY_CONFLICT",
                "Trạng thái sản phẩm đã thay đổi. Hãy tải lại danh sách.",
            );
        }

        if (action === "show") {
            const activeModel = await tx.productModel.findFirst({
                where: {
                    productId: target.productId,
                    shopId: target.shopId,
                    status: "active",
                },
                select: { id: true },
            });

            if (!activeModel) {
                throw new SellerProductError(
                    409,
                    "PRODUCT_HAS_NO_ACTIVE_MODELS",
                    "Hãy hiện ít nhất một biến thể trước khi hiện lại sản phẩm.",
                );
            }
        }

        const result = await tx.product.updateMany({
            where: {
                ...ownedProductWhere(target),
                status: fromStatus,
                shop: { ownerId: target.ownerId, status: "active" },
                ...(action === "show"
                    ? { category: { isActive: true, isLeaf: true } }
                    : {}),
            },
            data: { status: toStatus },
        });

        if (result.count !== 1) {
            throw new SellerProductError(
                409,
                "PRODUCT_VISIBILITY_CONFLICT",
                "Sản phẩm không còn đủ điều kiện để đổi trạng thái.",
            );
        }

        return { id: target.productId.toString(), status: toStatus };
    }, { isolationLevel: "ReadCommitted" });
}

export async function softDeleteSellerProduct(
    target: SellerProductTarget,
): Promise<void> {
    const result = await prisma.product.updateMany({
        where: {
            ...ownedProductWhere(target),
            shop: { ownerId: target.ownerId, status: "active" },
        },
        data: {
            status: "deleted",
            deletedAt: new Date(),
        },
    });

    if (result.count === 0) {
        throw new SellerProductError(
            404,
            "PRODUCT_NOT_FOUND",
            "Không tìm thấy sản phẩm.",
        );
    }
}

export async function lockSellerProductForModelEdit(
    tx: Prisma.TransactionClient,
    { productId, shopId, ownerId }: SellerProductTarget,
): Promise<ProductStatus> {
    const [product] = await tx.$queryRaw<{ status: ProductStatus }[]>`
        SELECT p."status"
        FROM "products" AS p
        INNER JOIN "shops" AS s ON s."id" = p."shop_id"
        WHERE p."id" = ${productId}
          AND p."shop_id" = ${shopId}
          AND s."owner_id" = ${ownerId}
          AND s."status" = 'active'
          AND p."deleted_at" IS NULL
        FOR NO KEY UPDATE OF p
    `;
    if (!product) {
        throw new SellerProductError(404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm.");
    }
    if (product.status !== "active" && product.status !== "hidden") {
        throw new SellerProductError(409, "PRODUCT_NOT_EDITABLE", "Sản phẩm hiện không thể chỉnh sửa biến thể.");
    }
    return product.status
}

async function refreshSellerProductPriceRange(
    tx: Prisma.TransactionClient,
    { productId, shopId }: SellerProductTarget,
): Promise<boolean> {
    const { _min, _max } = await tx.productModel.aggregate({
        where: { productId, shopId, status: "active" },
        _min: { price: true },
        _max: { price: true },
    });

    if (_min.price === null || _max.price === null) {
        return false;
    }

    await tx.product.update({
        where: { id: productId },
        data: { minPrice: _min.price, maxPrice: _max.price },
    });

    return true;
}

export async function setSellerModelVisibility(
    target: SellerProductTarget,
    modelId: bigint,
    action: SellerProductVisibilityAction,
) {
    const status = action === "hide" ? "hidden" : "active";
    const previousStatus = action === "hide" ? "active" : "hidden";
    const scope = { id: modelId, productId: target.productId, shopId: target.shopId };

    return prisma.$transaction(async (tx) => {
        await lockSellerProductForModelEdit(tx, target);

        const updated = await tx.productModel.updateMany({
            where: { ...scope, status: previousStatus },
            data: { status },
        });

        if (updated.count !== 1) {
            const model = await tx.productModel.findFirst({
                where: { ...scope, status: { not: "deleted" } },
                select: { id: true },
            });
            if (!model) {
                throw new SellerProductError(404, "MODEL_NOT_FOUND", "Không tìm thấy biến thể.");
            }

            throw new SellerProductError(
                409, "MODEL_VISIBILITY_CONFLICT", "Trạng thái biến thể đã thay đổi. Hãy tải lại trang.",
            );
        }

        const hasActiveModels = await refreshSellerProductPriceRange(tx, target);

        if (action === "hide" && !hasActiveModels) {
            await tx.product.updateMany({
                where: {
                    id: target.productId,
                    shopId: target.shopId,
                    status: "active",
                },
                data: { status: "hidden" },
            });
        }

        return { id: modelId.toString(), status };
    }, { isolationLevel: "ReadCommitted" });
}

export async function updateSellerModelCommerce(
    target: SellerProductTarget,
    modelId: bigint,
    input: UpdateSellerModelCommerceInput,
) {
    const { productId, shopId } = target;

    return prisma.$transaction(async (tx) => {
        await lockSellerProductForModelEdit(tx, target);

        const model = await tx.productModel.findFirst({
            where: {
                id: modelId,
                productId,
                shopId,
            },
            select: { status: true, price: true, originalPrice: true },
        })

        if (!model) {
            throw new SellerProductError(404, "MODEL_NOT_FOUND", "Không tìm thấy biến thể.");
        }

        if (model.status !== "active") {
            throw new SellerProductError(409, "MODEL_NOT_ACTIVE", "Biến thể đang tắt.");
        }

        if (input.price !== undefined || input.originalPrice !== undefined) {
            const price = input.price ?? model.price;
            const originalPrice = input.originalPrice ?? model.originalPrice;

            if (price > originalPrice) {
                throw new SellerProductError(
                    400,
                    "INVALID_PRICE_RANGE",
                    "Giá bán không được cao hơn giá gốc.",
                );
            }
        }

        if (input.stock !== undefined) {
            const result = await tx.inventory.updateMany({
                where: {
                    modelId,
                    reservedStock: { lte: input.stock },
                },
                data: { stock: input.stock },
            });

            if (result.count !== 1) {
                const inventory = await tx.inventory.findUnique({
                    where: { modelId },
                    select: { reservedStock: true },
                });

                if (!inventory) {
                    throw new SellerProductError(
                        409, "INVENTORY_NOT_FOUND", "Biến thể chưa có bản ghi tồn kho.",
                    );
                }

                throw new SellerProductError(
                    409,
                    "STOCK_BELOW_RESERVED",
                    `Tồn thực không được thấp hơn số đang giữ (${inventory.reservedStock}).`,
                );
            }
        }

        if (
            input.price !== undefined ||
            input.originalPrice !== undefined ||
            input.sku !== undefined
        ) {
            await tx.productModel.update({
                where: { id: modelId },
                data: {
                    ...(input.price !== undefined
                        ? { price: input.price }
                        : {}),
                    ...(input.originalPrice !== undefined
                        ? { originalPrice: input.originalPrice }
                        : {}),
                    ...(input.sku !== undefined ? { sku: input.sku } : {}),
                },
            });
        }

        if (input.price !== undefined) {
            await refreshSellerProductPriceRange(tx, target);
        }

        const updated = await tx.productModel.findUniqueOrThrow({
            where: { id: modelId },
            select: {
                sku: true,
                price: true,
                originalPrice: true,
                inventory: { select: { stock: true, reservedStock: true } },
            },
        });
        return {
            id: modelId.toString(),
            sku: updated.sku,
            price: updated.price.toString(),
            originalPrice: updated.originalPrice.toString(),
            stock: updated.inventory?.stock ?? 0,
            reservedStock: updated.inventory?.reservedStock ?? 0,
        };


    }, { isolationLevel: "ReadCommitted" });

}
