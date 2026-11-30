export type ShopProductDetailData={
    id:string;
    name:string;
    logoUrl?:string|null;
}
export type ShopStatus =
    | "pending"
    | "active"
    | "suspended"
    | "closed";

export type SellerShop = {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    logoUrl: string | null;
    bannerUrl: string | null;
    status: ShopStatus;
    isOfficial: boolean;
};

export type GetMyShopResponse = {
    shop: SellerShop | null;
};