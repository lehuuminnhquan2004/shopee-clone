import { prisma } from "../lib/prisma.js";
import { toPublicUrl } from "../lib/uploadUrl.js";
import { SellerProductError } from "../services/seller-product.service.js";
import { parseSaveSellerProductRevision } from "../validators/seller-product-revision.validator.js";

export async function listPendingProductRevisions(page: number, limit: number) {
    const rows = await prisma.productRevision.findMany({
        where: { status: "pending" },
        orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit + 1,
        select: {
            id: true,
            productId: true,
            version: true,
            updatedAt: true,
            product: {
                select: {
                    name: true,
                    status: true,
                    shop: { select: { name: true, status: true } },
                },
            },
        },
    });

    return {
        items: rows.slice(0, limit).map((row) => ({
            revisionId: row.id.toString(),
            productId: row.productId.toString(),
            version: row.version,
            updatedAt: row.updatedAt.toISOString(),
            productName: row.product.name,
            productStatus: row.product.status,
            shopName: row.product.shop.name,
            shopStatus: row.product.shop.status,
        })),
        pagination: {
            page,
            limit,
            hasNextPage: rows.length > limit && page < 1000,
        },
    };
}

export async function getAdminProductRevisionDetail(revisionId: bigint) {
    const revision = await prisma.productRevision.findUnique({
        where: { id: revisionId },
        select: {
            id: true,
            status: true,
            version: true,
            payload: true,
            updatedAt: true,
            rejectionReason: true,
            product: {
                select: {
                    id: true,
                    shopId: true,
                    status: true,
                    name: true,
                    description: true,
                    category: { select: { id: true, name: true } },
                    images: {
                        orderBy: [{ position: "asc" }, { id: "asc" }],
                        select: { url: true },
                    },
                },
            },
        },
    });

    if (!revision) {
        throw new SellerProductError(404, "REVISION_NOT_FOUND", "Không tìm thấy bản sửa.");
    }
    if (revision.status !== "pending") {
        throw new SellerProductError(409, "REVISION_NOT_PENDING", "Bản sửa đã được xử lý hoặc đã rút.");
    }

    const { payload } = parseSaveSellerProductRevision({
        expected: null,
        payload: revision.payload,
    });

    const { product } = revision;
    const current = {
        name: product.name,
        description: product.description,
        category: { id: product.category.id.toString(), name: product.category.name },
        images: product.images.map(({ url }) => toPublicUrl(url) ?? url),
    };

    let proposedCategory: { id: string; name: string | null } = current.category;

    if (payload.categoryId !== undefined) {
        const category = await prisma.category.findUnique({
            where: { id: BigInt(payload.categoryId) },
            select: { name: true },
        });
        proposedCategory = { id: payload.categoryId, name: category?.name ?? null };
    }

    const proposed = {
        name: payload.name ?? current.name,
        description: payload.description === undefined ? current.description : payload.description,
        category: proposedCategory,
        images: payload.imageKeys === undefined
            ? current.images
            : payload.imageKeys.map((key) => toPublicUrl(key) ?? key),
    };

    return {
        revisionId: revision.id.toString(),
        productId: product.id.toString(),
        status: revision.status,
        version: revision.version,
        current,
        proposed,
    };
}
