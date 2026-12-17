import { api } from "../lib/api";

export type UploadedProductImage = {
    key: string;
    url: string;
};

export type CreateSellerProductPayload = {
    categoryId: string;
    name: string;
    description: string;
    conditionType: "new" | "used";
    weightGram: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    imageKeys: string[];
    tiers: {
        name: string;
        options: string[];
        optionImageKeys?: (string | null)[];
    }[];
    models: {
        optionIndexes: number[];
        sku: string | null;
        gtin: string | null;
        price: number;
        stock: number;
    }[];
};

type CreatedSellerProduct = {
    id: string;
    slug: string;
    status: "draft";
};

export type SellerDraftSummary = {
    id: string;
    name: string;
    status: "draft" | "rejected";
    updatedAt: string;
    minPrice: string;
    maxPrice: string;
    imageUrl: string | null;
};

export type SellerDraft = {
    id: string;
    updatedAt: string;
    name: string;
    description: string | null;
    categoryId: string;
    categoryName: string;
    conditionType: "new" | "used";
    weightGram: number;
    lengthCm: string | null;
    widthCm: string | null;
    heightCm: string | null;
    images: UploadedProductImage[];
    tiers: { name: string; options: { value: string; image: UploadedProductImage | null }[] }[];
    models: { optionIndexes: number[]; price: string; stock: string; sku: string; gtin: string }[];
};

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

const draftsPath = "/api/seller/products/drafts";
const draftPath = (id: string) => `${draftsPath}/${encodeURIComponent(id)}`;

export async function getSellerDrafts(before?: string, signal?: AbortSignal) {
    const { data } = await api.get<SellerDraftPage>(draftsPath, { params: { before }, signal });
    return data;
}

export async function getSellerDraft(id: string, signal: AbortSignal) {
    const { data } = await api.get<SellerDraft>(draftPath(id), { signal });
    return data;
}

export async function updateSellerDraft(id: string, updatedAt: string, payload: CreateSellerProductPayload) {
    await api.put(draftPath(id), { ...payload, updatedAt });
}

export async function deleteSellerDraft(id: string) {
    await api.delete(draftPath(id));
}
