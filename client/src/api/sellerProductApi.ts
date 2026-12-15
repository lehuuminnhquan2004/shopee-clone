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
