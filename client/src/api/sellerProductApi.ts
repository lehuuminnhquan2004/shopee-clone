import { api } from "../lib/api";
import type { CreatedSellerProduct, CreateSellerProductPayload, SaveSellerProductRevisionInput, SellerDraft, SellerDraftSummary, SellerProductDetail, SellerProductRevision, SellerProductRevisionToken, SellerProductsPageData, SellerProductStatus, UploadedProductImage } from "../types/sellerProduct";
import type { UpdateSellerModelCommercePayload } from "../types/sellerProduct";



export type SellerDraftPage = { items: SellerDraftSummary[]; nextBefore: string | null };

export async function uploadSellerProductImage(file: File) {
    const body = new FormData();
    body.append("image", file);

    const { data } = await api.post<UploadedProductImage>(
        "/api/seller/products/images",
        body,
        { timeout: 60_000 },
    );

    return data;
}

export async function createSellerProduct(payload: CreateSellerProductPayload) {
    const { data } = await api.post<CreatedSellerProduct>(
        "/api/seller/products",
        payload,
    );

    return data;
}
export async function submitProductForReview(productId: string) {
    const { data } = await api.patch<{
        id: string;
        status: "pending_review";
    }>(`/api/seller/products/${encodeURIComponent(productId)}/submit-review`);

    return data;
}

export async function getSellerDrafts(before?: string, signal?: AbortSignal) {
    const { data } = await api.get<SellerDraftPage>(`/api/seller/products/drafts`, { params: { before }, signal });
    return data;
}

export async function getSellerDraft(id: string, signal: AbortSignal) {
    const { data } = await api.get<SellerDraft>(`/api/seller/products/drafts/${encodeURIComponent(id)}`, { signal });
    return data;
}

export async function updateSellerDraft(id: string, updatedAt: string, payload: CreateSellerProductPayload) {
    await api.put(`/api/seller/products/drafts/${encodeURIComponent(id)}`, { ...payload, updatedAt });
}

export async function deleteSellerDraft(id: string) {
    await api.delete(`/api/seller/products/drafts/${encodeURIComponent(id)}`);
}

export async function getSellerProducts(
    params: { page: number; limit: number; status?: SellerProductStatus },
    signal?: AbortSignal,
) {
    const { data } = await api.get<SellerProductsPageData>(`/api/seller/products`, {
        params,
        signal,
        timeout: 10000,
    });

    return data;
}

export async function getSellerProductDetail(productId: string, signal?: AbortSignal) {
    const { data } = await api.get<SellerProductDetail>(
        `/api/seller/products/${encodeURIComponent(productId)}`,
        { signal, timeout: 10000 },
    );

    return data;
}

export async function updateSellerProductVisibility(
    productId: string,
    action: "hide" | "show",
) {
    const { data } = await api.patch<{ id: string; status: "active" | "hidden" }>(
        `/api/seller/products/${encodeURIComponent(productId)}/visibility`,
        { action },
    );

    return data;
}

export async function deleteSellerProduct(productId: string) {
    await api.delete(`/api/seller/products/${encodeURIComponent(productId)}`);
}

export async function updateSellerModelCommerce(
    productId: string,
    modelId: string,
    payload: UpdateSellerModelCommercePayload,
) {
    await api.patch(
        `/api/seller/products/${encodeURIComponent(productId)}/models/${encodeURIComponent(modelId)}/commerce`,
        payload,
        { timeout: 10000 },
    );
}

export async function updateSellerModelVisibility(
    productId: string,
    modelId: string,
    action: "hide" | "show",
) {
    await api.patch(
        `/api/seller/products/${encodeURIComponent(productId)}/models/${encodeURIComponent(modelId)}/visibility`,
        { action },
        { timeout: 10000 },
    );
}

export async function getSellerProductRevision(
    productId: string,
    signal?: AbortSignal,
): Promise<SellerProductRevision | null> {
    const { data } = await api.get<{ revision: SellerProductRevision | null }>(
        `/api/seller/products/${encodeURIComponent(productId)}/revision`,
        { signal, timeout: 10_000 },
    );

    return data.revision;
}

export async function saveSellerProductRevision(
    productId: string,
    input: SaveSellerProductRevisionInput,
): Promise<SellerProductRevision> {
    const { data } = await api.put<{ revision: SellerProductRevision }>(
        `/api/seller/products/${encodeURIComponent(productId)}/revision`,
        input,
        { timeout: 10_000 },
    );

    return data.revision;
}

export async function withdrawSellerProductRevision(
    productId: string,
    revision: SellerProductRevisionToken,
): Promise<SellerProductRevision> {
    const { data } = await api.patch<{ revision: SellerProductRevision }>(
        `/api/seller/products/${encodeURIComponent(productId)}/revisions/${encodeURIComponent(revision.id)}/withdraw`,
        { version: revision.version },
        { timeout: 10_000 },
    );

    return data.revision;
}
