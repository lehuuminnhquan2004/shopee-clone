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

export type CreatedSellerProduct = {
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

export type SellerProductStatus =
    | "draft"
    | "pending_review"
    | "rejected"
    | "active"
    | "hidden"
    | "banned";

export type SellerProductSummary = {
    id: string;
    name: string;
    status: SellerProductStatus;
    minPrice: string;
    maxPrice: string;
    soldCount: number;
    updatedAt: string;
    imageUrl: string | null;
    availableStock: number;
};

export type SellerProductsPageData = {
    products: SellerProductSummary[];
    pagination: {
        page: number;
        limit: number;
        hasNextPage: boolean;
    };
};

export type SellerProductModelDetail = {
    id: string;
    sku: string | null;
    name: string | null;
    status: "active" | "hidden" | "deleted";
    price: string;
    stock: number;
    reservedStock: number;
    originalPrice: string;
    gtin: string | null;
};

export type UpdateSellerModelCommercePayload = {
    price?: number;
    originalPrice?: number;
    stock?: number;
    sku?: string | null;
};

export type SellerProductDetail = {
    id: string;
    name: string;
    description: string | null;
    status: SellerProductStatus;
    updatedAt: string;
    category: { id: string; name: string };
    images: { id: string; url: string; position: number; key: string | null }[];
    imageKeys: string[];
    models: SellerProductModelDetail[];
    conditionType: "new" | "used";
    weightGram: number;
    lengthCm: string | null;
    widthCm: string | null;
    heightCm: string | null;
    createdAt: string;
};

export type SellerProductRevisionStatus =
    | "pending"
    | "approved"
    | "rejected"
    | "withdrawn";

export type SellerProductRevisionPayload = {
    name?: string;
    description?: string | null;
    categoryId?: string;
    imageKeys?: string[];
};

export type SellerProductRevision = {
    id: string;
    productId: string;
    status: SellerProductRevisionStatus;
    version: number;
    payload: SellerProductRevisionPayload;
    rejectionReason: string | null;
    reviewedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export type SellerProductRevisionToken = Pick<
    SellerProductRevision,
    "id" | "version"
>;

export type SaveSellerProductRevisionInput = {
    expected: SellerProductRevisionToken | null;
    payload: SellerProductRevisionPayload;
};