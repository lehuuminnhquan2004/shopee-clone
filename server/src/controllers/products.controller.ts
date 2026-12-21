import { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { parseQuery } from "../lib/searchText.js";
import { findSearchProducts, PRODUCT_SEARCH_SORTS } from "../services/product-search.service.js";
import { parseProductId } from "../validators/product-id.validator.js";

const SEARCH_PAGE_SIZE = 20;
const MAX_SEARCH_PAGE = 1_000;

export async function getProducts(
    _req: Request,
    res: Response
): Promise<void> {
    try {
        const products = await prisma.product.findMany({
            where: {
                status: 'active',
            },
            orderBy: [
                { createdAt: 'desc' },
                { id: 'asc' },
            ],
            select: {
                id: true,
                name: true,
                slug: true,
                minPrice: true,
                soldCount: true,
                images: {
                    orderBy: [{ position: 'asc' }],
                    take: 1,
                    select: { url: true },
                },
            },
        });
        res.status(200).json(
            products.map((product) => ({
                id: product.id.toString(),
                name: product.name,
                slug: product.slug,
                minPrice: product.minPrice.toString(),
                soldCount: product.soldCount,
                imageUrl: product.images[0]?.url ?? null,
            }))
        );
    } catch (error) {
        console.error('Không lấy được sản phẩm', error);
        res.status(500).json({ message: `Không lấy được sản phẩm` });
        return
    }

}
export async function getCategoryIdProducts(
    req: Request<{ categoryId: string }>,
    res: Response
): Promise<void> {
    const { categoryId } = req.params;
    const MAX_BIGINT = 9223372036854775807n;
    if (!/^[0-9]{1,19}$/.test(categoryId) || BigInt(categoryId) > MAX_BIGINT) {
        res.status(400).json({ message: "Thông tin không hợp lệ" })
        return
    }
    const category_id = BigInt(categoryId)

    const priceRange = readProductPriceRange(req.query.minPrice, req.query.maxPrice);
    if (priceRange === null) {
        res.status(400).json({
            code: "INVALID_SEARCH_PRICE_RANGE",
            message: INVALID_PRICE_RANGE_MESSAGE,
        });
        return;
    }

    const minRating = parseMinRating(req.query.minRating);

    if (minRating === null) {
        res.status(400).json({
            code: "INVALID_MIN_RATING",
            message: "Mức đánh giá phải là số nguyên từ 1 đến 5.",
        });
        return;
    }

    try {
        const category = await prisma.category.findFirst({
            where: { id: category_id, },
            select: { isActive: true, },
        })
        if (!category || category.isActive === false) {
            res.status(400).json({ message: "Thông tin không hợp lệ" })
            return
        }
    } catch (error) {
        console.error('Không lấy được danh mục', error);
        res.status(500).json({ message: `Không lấy được danh mục` });
        return
    }
    try {
        const products = await prisma.product.findMany({
            where: {
                status: 'active',
                ...(priceRange.minPrice !== undefined || priceRange.maxPrice !== undefined
                    ? {
                        minPrice: {
                            ...(priceRange.minPrice === undefined ? {} : { gte: priceRange.minPrice }),
                            ...(priceRange.maxPrice === undefined ? {} : { lte: priceRange.maxPrice }),
                        },
                    }
                    : {}),
                ...(minRating === undefined
                    ? {}
                    : {
                        ratingAvg: { gte: minRating },
                        ratingCount: { gt: 0 },
                    }),
                OR: [
                    { categoryId: category_id },
                    { category: { parentId: category_id, isActive: true } },
                ],
            },
            orderBy: [
                { createdAt: 'desc' },
            ],
            select: {
                id: true,
                name: true,
                slug: true,
                minPrice: true,
                soldCount: true,
                images: {
                    orderBy: [{ position: 'asc' }],
                    take: 1,
                    select: { url: true },
                },
            },
        })
        res.status(200).json(
            products.map((product) => ({
                id: product.id.toString(),
                name: product.name,
                slug: product.slug,
                minPrice: product.minPrice.toString(),
                soldCount: product.soldCount,
                imageUrl: product.images[0]?.url ?? null,
            }))
        );
    } catch (error) {
        console.error('Không lấy được sản phẩm', error);
        res.status(500).json({ message: `Không lấy được sản phẩm` });
    }

}
export async function getProductById(
    req: Request<{ id: string }>,
    res: Response
): Promise<void> {
    const { id } = req.params
    const MAX_BIGINT = 9223372036854775807n;
    if (!id || !/^[0-9]{1,19}$/.test(id) || BigInt(id) > MAX_BIGINT) {
        res.status(400).json({ message: "Thông tin không hợp lệ" })
        return
    }
    const id_bigint = BigInt(id)
    try {
        const product = await prisma.product.findFirst({
            where: {
                id: id_bigint,
                status: 'active',
            }, select: {
                id: true,
                name: true,
                description: true,
                minPrice: true,
                maxPrice: true,
                ratingAvg: true,
                ratingCount: true,
                soldCount: true,
                images: {
                    orderBy: [{ position: 'asc' }],
                    select: {
                        id: true,
                        position: true,
                        url: true
                    },
                },
                shop: {
                    select: {
                        id: true,
                        name: true,
                        logoUrl: true
                    },
                },
                tiers: {
                    orderBy: { position: 'asc' },
                    select: {
                        id: true,
                        name: true,
                        options: {
                            orderBy: { position: 'asc' },
                            select: {
                                id: true,
                                value: true,
                                imageUrl: true,
                            },
                        },
                    },
                },
                models: {
                    where: { status: 'active' },
                    orderBy: { id: 'asc' },
                    select: {
                        id: true,
                        name: true,
                        optionKey: true,
                        price: true,
                        inventory: {
                            select: {
                                modelId: true,
                                stock: true,
                                reservedStock: true,
                            }
                        }
                    },
                }

            },
        })
        if (!product) {
            res.status(404).json({ message: "Không tìm thấy sản phẩm" })
            return
        }
        res.status(200).json({
            id: product.id.toString(),
            name: product.name,
            description: product.description ?? null,
            minPrice: product.minPrice.toString(),
            maxPrice: product.maxPrice.toString(),
            ratingAvg: product.ratingAvg.toString(),
            ratingCount: product.ratingCount,
            soldCount: product.soldCount,
            images: product.images.map((image) => {
                return ({
                    id: image.id.toString(),
                    position: image.position,
                    url: image.url
                })
            }),
            shop: {
                id: product.shop.id.toString(),
                name: product.shop.name,
                logoUrl: product.shop?.logoUrl ?? null,
            },
            tiers: product.tiers.map((tier) => ({
                id: tier.id.toString(),
                name: tier.name,
                options: tier.options.map((option) => ({
                    id: option.id.toString(),
                    value: option.value,
                    imageUrl: option.imageUrl ?? null,
                }))
            })),
            models: product.models.map((model) => ({
                id: model.id.toString(),
                name: model.name,
                optionKey: model.optionKey,
                price: model.price.toString(),
                inventory: {
                    modelId: model.id.toString(),
                    stock: model.inventory?.stock ?? 0,
                    reservedStock: model.inventory?.reservedStock ?? 0,
                },
            }))
        })
    } catch (err) {
        console.error('Không lấy được sản phẩm', err)
        res.status(500).json({ message: "Không lấy được sản phẩm" })
    }

}

const MAX_FILTER_PRICE = 100_000_000n;
const INVALID_PRICE_RANGE_MESSAGE =
    "Giá phải là số nguyên từ 0 đến 100.000.000₫ và giá từ không được lớn hơn giá đến.";

//Kiem tra giá đầu vào
function parseFilterPrice(value: unknown): bigint | null | undefined {
    if (value === undefined) return undefined;

    if (typeof value !== "string" || !/^(0|[1-9]\d{0,8})$/.test(value)) {
        return null;
    }

    const price = BigInt(value);
    return price <= MAX_FILTER_PRICE ? price : null;
}
//Kiểm tra Rating đầu vào
function parseMinRating(value: unknown): number | null | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== "string" || !/^[1-5]$/.test(value)) return null;

    return Number(value);
}

function readProductPriceRange(rawMin: unknown, rawMax: unknown) {
    const minPrice = parseFilterPrice(rawMin);
    const maxPrice = parseFilterPrice(rawMax);

    if (
        minPrice === null ||
        maxPrice === null ||
        (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)
    ) {
        return null;
    }

    return { minPrice, maxPrice };
}

export async function searchProducts(
    req: Request,
    res: Response,
): Promise<void> {
    const rawQuery = req.query.q ?? "";
    const rawPage = req.query.page ?? "1";
    const rawSort = req.query.sort ?? "relevance";

    if (typeof rawQuery !== "string" || rawQuery.length > 300) {
        res.status(400).json({
            code: "INVALID_SEARCH_QUERY",
            message: "Từ khóa tìm kiếm phải là chuỗi tối đa 300 ký tự.",
        });
        return;
    }

    if (
        typeof rawPage !== "string" ||
        !/^[1-9]\d{0,3}$/.test(rawPage) ||
        Number(rawPage) > MAX_SEARCH_PAGE
    ) {
        res.status(400).json({
            code: "INVALID_SEARCH_PAGE",
            message: "Số trang phải từ 1 đến 1000.",
        });
        return;
    }

    const page = Number(rawPage);
    const { normalized, terms } = parseQuery(rawQuery);

    const pagination = {
        page,
        pageSize: SEARCH_PAGE_SIZE,
        totalPages: 0,
        hasNextPage: false,
    };

    const sort = PRODUCT_SEARCH_SORTS.find((value) => value === rawSort);
    if (!sort) {
        res.status(400).json({
            code: "INVALID_SEARCH_SORT",
            message: "Kiểu sắp xếp không hợp lệ.",
        });
        return;
    }

    const rawCategoryId = req.query.categoryId;
    const categoryId = rawCategoryId === undefined
        ? undefined
        : parseProductId(rawCategoryId);

    if (categoryId === null) {
        res.status(400).json({
            code: "INVALID_SEARCH_CATEGORY",
            message: "ID danh mục không hợp lệ.",
        });
        return;
    }

    const priceRange = readProductPriceRange(req.query.minPrice, req.query.maxPrice);
    if (priceRange === null) {
        res.status(400).json({
            code: "INVALID_SEARCH_PRICE_RANGE",
            message: INVALID_PRICE_RANGE_MESSAGE,
        });
        return;
    }

    const minRating = parseMinRating(req.query.minRating);

    if (minRating === null) {
        res.status(400).json({
            code: "INVALID_MIN_RATING",
            message: "Mức đánh giá phải là số nguyên từ 1 đến 5.",
        });
        return;
    }

    if (terms.length === 0) {
        res.json({ products: [], matchType: "exact", pagination });
        return;
    }

    try {
        const rows = await findSearchProducts({
            normalized,
            terms,
            sort,
            categoryId,
            ...priceRange,
            minRating,
            limit: SEARCH_PAGE_SIZE,
            offset: (page - 1) * SEARCH_PAGE_SIZE,
        });
        const totalPages = Math.min(
            MAX_SEARCH_PAGE,
            Math.ceil(Number(rows.totalCount) / SEARCH_PAGE_SIZE),
        );

        res.json({
            products: rows.data.slice(0, SEARCH_PAGE_SIZE),
            matchType: rows.matchType,
            pagination: {
                ...pagination,
                totalPages,
                hasNextPage: page < totalPages,
            },
        });
    } catch (error) {
        console.error("Search products failed:", error);
        res.status(500).json({ message: "Không thể tìm kiếm sản phẩm." });
    }
}
