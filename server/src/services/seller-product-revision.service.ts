import { ProductRevision } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { SaveSellerProductRevisionInput, validateSellerProductRevisionReferences } from "../validators/seller-product-revision.validator.js";
import { lockSellerProductForModelEdit, ownedProductWhere, SellerProductError, SellerProductTarget } from "./seller-product.service.js";

function serializeSellerProductRevision(revision: ProductRevision) {
    return {
        id: revision.id.toString(),
        productId: revision.productId.toString(),
        status: revision.status,
        version: revision.version,
        payload: revision.payload,
        rejectionReason: revision.rejectionReason,
        reviewedAt: revision.reviewedAt?.toISOString() ?? null,
        createdAt: revision.createdAt.toISOString(),
        updatedAt: revision.updatedAt.toISOString(),
    };
}

export async function getLatestSellerProductRevision(target: SellerProductTarget) {
    const product = await prisma.product.findFirst({
        where: {
            ...ownedProductWhere(target),
            shop: { ownerId: target.ownerId, status: "active" },
        },
        select: {
            revisions: {
                orderBy: { id: "desc" },
                take: 1,
            },
        },
    });

    if (!product) {
        throw new SellerProductError(
            404,
            "PRODUCT_NOT_FOUND",
            "Không tìm thấy sản phẩm.",
        );
    }

    const latest = product.revisions[0];
    return latest ? serializeSellerProductRevision(latest) : null;
}

function productRevisionConflict() {
    return new SellerProductError(
        409,
        "PRODUCT_REVISION_CONFLICT",
        "Bản sửa đã thay đổi. Hãy tải lại trước khi tiếp tục.",
    );
}
export async function saveSellerProductRevision(
    target: SellerProductTarget,
    input: SaveSellerProductRevisionInput,
) {
    return prisma.$transaction(async (tx) => {
        await lockSellerProductForModelEdit(tx, target);

        const pending = await tx.productRevision.findFirst({
            where: {
                productId: target.productId,
                status: "pending",
            },
            select: { id: true, version: true },
        });

        const { expected, payload } = input;
        if (expected === null) {
            if (pending) throw productRevisionConflict();

            await validateSellerProductRevisionReferences(tx, target, payload);

            const revision = await tx.productRevision.create({
                data: {
                    productId: target.productId,
                    payload,
                },
            });

            return {
                created: true,
                revision: serializeSellerProductRevision(revision),
            };
        }

        if (!pending || pending.id !== expected.id || pending.version !== expected.version) {
            throw productRevisionConflict();
        }

        await validateSellerProductRevisionReferences(tx, target, payload);

        const result = await tx.productRevision.updateMany({
            where: {
                id: expected.id,
                productId: target.productId,
                status: "pending",
                version: expected.version,
            },
            data: {
                payload,
                version: { increment: 1 },
            },
        });

        if (result.count !== 1) throw productRevisionConflict();

        const revision = await tx.productRevision.findUniqueOrThrow({
            where: { id: expected.id },
        });

        return {
            created: false,
            revision: serializeSellerProductRevision(revision),
        };
    }, { isolationLevel: "ReadCommitted" });
}

export async function withdrawSellerProductRevision(
    target: SellerProductTarget,
    revisionId: bigint,
    version: number,
) {
    return prisma.$transaction(async (tx) => {
        await lockSellerProductForModelEdit(tx, target);

        const result = await tx.productRevision.updateMany({
            where: {
                id: revisionId,
                productId: target.productId,
                status: "pending",
                version,
            },
            data: { status: "withdrawn" },
        });

        if (result.count !== 1) throw productRevisionConflict();

        const revision = await tx.productRevision.findUniqueOrThrow({
            where: { id: revisionId },
        });

        return serializeSellerProductRevision(revision);
    }, { isolationLevel: "ReadCommitted" });
}