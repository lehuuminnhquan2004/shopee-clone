import { api } from "../lib/api";
import type { ConfirmSellerOrderResponse, GetSellerOrdersResponse, SellerOrdersQuery } from "../types/sellerOrder";
import type { GetMyShopResponse } from "../types/shop";

export async function getMyShop(signal?: AbortSignal): Promise<GetMyShopResponse> {
    const { data } = await api.get<GetMyShopResponse>("/api/seller/shop",
        {
            signal,
            timeout: 10000,
        },
    );

    return data;
}
export async function getSellerOrders(query: SellerOrdersQuery = {},signal?: AbortSignal): Promise<GetSellerOrdersResponse> {
    const { data } = await api.get<GetSellerOrdersResponse>("/api/seller/orders",
        {
            params: query,
            signal,
            timeout: 10000,
        },
    );

    return data;
}
export async function confirmSellerOrder(orderId: string): Promise<ConfirmSellerOrderResponse> {
    const { data } = await api.patch<ConfirmSellerOrderResponse>(`/api/seller/orders/${encodeURIComponent(orderId)}/confirm`,
        undefined,
        {
            timeout: 15000,
        },
    );

    return data;
}