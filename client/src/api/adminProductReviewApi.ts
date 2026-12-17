import { api } from "../lib/api";

export type PendingProduct = {
    id: string;
    name: string;
    description: string | null;
    shopName: string;
    categoryName: string;
    minPrice: string;
    maxPrice: string;
    images: { id: string; url: string }[];
    optionImages: {
        id: string;
        tierName: string;
        optionName: string;
        url: string;
    }[];
};

export async function getPendingProducts(signal?: AbortSignal) {
    const { data } = await api.get<PendingProduct[]>(
        "/api/admin/products/pending",
        { signal },
    );
    return data;
}

export async function reviewProduct(id: string, action: "approve" | "reject") {
    await api.patch(`/api/admin/products/${encodeURIComponent(id)}/${action}`);
}