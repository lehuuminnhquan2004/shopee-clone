import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { normalizeSearchText } from "../lib/searchText.js";
import { toPublicUrl } from "../lib/uploadUrl.js";
import { getDraftImageKey, SellerProductError } from "../services/seller-product.service.js";
import { parseSaveSellerProductRevision, validateSellerProductRevisionReferences } from "../validators/seller-product-revision.validator.js";
import { ProductValidationError } from "../validators/seller-product.validator.js";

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

type RevisionPayload = ReturnType<typeof parseSaveSellerProductRevision>["payload"];

function parseStoredRevisionPayload(value: unknown): RevisionPayload {
    try {
        return parseSaveSellerProductRevision({
            expected: null,
            payload: value,
        }).payload;
    } catch (error) {
        if (error instanceof ProductValidationError) {
            throw new SellerProductError(
                409,
                "PRODUCT_REVISION_INVALID",
                "Bản sửa đã lưu không hợp lệ. Seller cần gửi lại.",
            );
        }

        throw error;
    }
}

const PRODUCT_IMAGE_CLEANUP_DELAY_MS = 5 * 60_000;

async function applyApprovedProductRevision(
    tx: Prisma.TransactionClient,
    productId: bigint,
    payload: RevisionPayload,
): Promise<void> {
    const product = await tx.product.findUnique({
        where: { id: productId },
        select: {
            id: true,
            shopId: true,
            categoryId: true,
            status: true,
            deletedAt: true,
            shop: { select: { status: true } },
            images: { select: { url: true } },
        },
    });

    if (
        !product ||
        product.deletedAt !== null ||
        (product.status !== "active" && product.status !== "hidden") ||
        product.shop.status !== "active"
    ) {
        throw new SellerProductError(
            409,
            "PRODUCT_REVISION_NOT_APPLICABLE",
            "Sản phẩm hoặc shop không còn đủ điều kiện để duyệt.",
        );
    }

    // Danh mục và ảnh đề xuất còn dùng được không
    try {
        await validateSellerProductRevisionReferences(
            tx,
            { productId: product.id, shopId: product.shopId },
            {
                ...payload,
                categoryId: payload.categoryId ?? product.categoryId.toString(),
            },
        );
    } catch (error) {
        if (error instanceof SellerProductError) {
            if (error.code === "INVALID_PRODUCT_CATEGORY") {
                throw new SellerProductError(
                    409,
                    "PRODUCT_REVISION_CATEGORY_UNAVAILABLE",
                    "Danh mục của bản sửa không còn là danh mục lá đang hoạt động.",
                );
            }

            if (error.code === "INVALID_PRODUCT_IMAGES") {
                throw new SellerProductError(
                    409,
                    "PRODUCT_REVISION_IMAGES_UNAVAILABLE",
                    "Có ảnh không còn khả dụng. Seller cần cập nhật lại bản sửa.",
                );
            }
        }

        throw error;
    }
    //Phân biệt ảnh giữ lại và ảnh mới
    const retainedUrlsByKey = new Map<string, string>();
    for (const { url } of product.images) {
        const key = getDraftImageKey(url, product.shopId);
        if (key) retainedUrlsByKey.set(key, url);
    }

    const newKeys = (payload.imageKeys ?? []).filter((key) => !retainedUrlsByKey.has(key));

    if (newKeys.length > 0) {
        const claimed = await tx.productImageUpload.updateMany({
            where: { key: { in: newKeys }, shopId: product.shopId, usedAt: null },
            data: { usedAt: new Date() },
        });

        if (claimed.count !== newKeys.length) {
            throw new SellerProductError(
                409,
                "PRODUCT_REVISION_IMAGES_UNAVAILABLE",
                "Có ảnh đã được sử dụng. Seller cần cập nhật lại bản sửa.",
            );
        }
    }

    // Cập nhật tên, mô tả, danh mục
    await tx.product.update({
        where: { id: product.id },
        data: {
            ...(payload.name !== undefined
                ? { name: payload.name, searchText: normalizeSearchText(payload.name) }
                : {}),
            ...(payload.description !== undefined
                ? { description: payload.description }
                : {}),
            ...(payload.categoryId !== undefined
                ? { categoryId: BigInt(payload.categoryId) }
                : {}),
        },
    });

    //Thay danh sách ảnh
    if (payload.imageKeys !== undefined) {
        const nextKeys = new Set(payload.imageKeys);

        const removedKeys = [...retainedUrlsByKey.keys()].filter(
            (key) => !nextKeys.has(key),
        );

        await tx.productImage.deleteMany({
            where: { productId: product.id },
        });

        await tx.productImage.createMany({
            data: payload.imageKeys.map((key, position) => ({
                productId: product.id,
                url: retainedUrlsByKey.get(key) ?? toPublicUrl(key) ?? key,
                position,
            })),
        });

        if (removedKeys.length > 0) {
            await tx.productImageUpload.updateMany({
                where: {
                    key: { in: removedKeys },
                    shopId: product.shopId,
                    usedAt: { not: null },
                },
                data: {
                    cleanupAfter: new Date(Date.now() + PRODUCT_IMAGE_CLEANUP_DELAY_MS),
                },
            });
        }
    }

}

export type RevisionDecision =
    | { action: "approve" }
    | { action: "reject"; reason: string };

function revisionConflict() {
    return new SellerProductError(
        409,
        "PRODUCT_REVISION_CONFLICT",
        "Bản sửa đã thay đổi hoặc đã được xử lý. Hãy tải lại.",
    );
}


export async function decideProductRevision(
    revisionId: bigint,
    version: number,
    adminId: bigint,
    decision: RevisionDecision,
) {
    return prisma.$transaction(async (tx) => {
        // Chỉ lấy productId để biết dòng sản phẩm cần khóa.
        const target = await tx.productRevision.findUnique({
            where: { id: revisionId },
            select: { productId: true },
        });

        if (!target) {
            throw new SellerProductError(
                404, "PRODUCT_REVISION_NOT_FOUND", "Không tìm thấy bản sửa.",
            );
        }

        const [lockedProduct] = await tx.$queryRaw<{ id: bigint }[]>`
            SELECT "id"
            FROM "products"
            WHERE "id" = ${target.productId}
            FOR NO KEY UPDATE
        `;

        if (!lockedProduct) {
            throw new SellerProductError(
                404, "PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm.",
            );
        }

        const revision = await tx.productRevision.findUnique({
            where: { id: revisionId },
            select: { productId: true, status: true, version: true, payload: true },
        });

        if (!revision || revision.status !== "pending" || revision.version !== version) {
            throw revisionConflict();
        }

        if (decision.action === "approve") {
            const payload = parseStoredRevisionPayload(revision.payload);
            await applyApprovedProductRevision(tx, revision.productId, payload);
        }

        const status = decision.action === "approve" ? "approved" : "rejected";
        const reviewedAt = new Date();
        const rejectionReason = decision.action === "reject" ? decision.reason : null;

        const result = await tx.productRevision.updateMany({
            where: {
                id: revisionId,
                productId: revision.productId,
                status: "pending",
                version,
            },
            data: { status, reviewedAt, reviewedById: adminId, rejectionReason },
        });

        if (result.count !== 1) throw revisionConflict();

        return {
            revisionId: revisionId.toString(),
            productId: revision.productId.toString(),
            status,
            version,
            reviewedAt: reviewedAt.toISOString(),
            rejectionReason,
        };
    }, { isolationLevel: "ReadCommitted" });
}


