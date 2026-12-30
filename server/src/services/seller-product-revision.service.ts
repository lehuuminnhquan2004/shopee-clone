import { ProductRevision } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { ownedProductWhere, SellerProductError, SellerProductTarget } from "./seller-product.service.js";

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

