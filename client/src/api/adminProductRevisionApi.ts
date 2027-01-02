import { api } from "../lib/api";

export type PendingProductRevision = {
    revisionId: string;
    productId: string;
    version: number;
    updatedAt: string;
    productName: string;
    productStatus: string;
    shopName: string;
    shopStatus: string;
};

export type PendingProductRevisionsPage = {
    items: PendingProductRevision[];
    pagination: {
        page: number;
        limit: number;
        hasNextPage: boolean;
    };
};

export type ProductRevisionContent = {
    name: string;
    description: string | null;
    category: { id: string; name: string | null };
    images: string[];
};

export type AdminProductRevisionDetail = {
    revisionId: string;
    productId: string;
    status: "pending";
    version: number;
    current: ProductRevisionContent;
    proposed: ProductRevisionContent;
};

export type AdminRevisionDecision =
    | { action: "approve" }
    | { action: "reject"; reason: string };

const endpoints = "/api/admin/products/revisions";

export async function getPendingProductRevisions(
    page: number,
    signal?: AbortSignal,
) {
    const { data } = await api.get<PendingProductRevisionsPage>(
        `${endpoints}/pending`,
        { params: { page, limit: 20 }, signal, timeout: 10_000 },
    );
    return data;
}

export async function getAdminProductRevision(
    revisionId: string,
    signal?: AbortSignal,
) {
    const { data } = await api.get<AdminProductRevisionDetail>(
        `${endpoints}/${encodeURIComponent(revisionId)}`,
        { signal, timeout: 10_000 },
    );
    return data;
}

export async function reviewAdminProductRevision(
    revisionId: string,
    version: number,
    decision: AdminRevisionDecision,
) {
    const body = decision.action === "reject"
        ? { version, reason: decision.reason }
        : { version };

    await api.patch(
        `${endpoints}/${encodeURIComponent(revisionId)}/${decision.action}`,
        body,
        { timeout: 10_000 },
    );
}