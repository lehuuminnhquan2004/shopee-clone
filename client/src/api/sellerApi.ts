import { api } from "../lib/api";
import type { ConfirmSellerOrderResponse, GetSellerOrdersResponse, SellerOrderReturnDetail, SellerOrdersQuery } from "../types/sellerOrder";
import type { PrepareSellerOrderInput, PrepareSellerOrderResponse } from "../types/shipment";
import type { GetMyShopResponse } from "../types/shop";
import type { SellerWalletResponse, SellerWalletSettlementsResponse } from "../types/sellerWallet";


export async function getMyShop(signal?: AbortSignal): Promise<GetMyShopResponse> {
    const { data } = await api.get<GetMyShopResponse>("/api/seller/shop",
        {
            signal,
            timeout: 10000,
        },
    );

    return data;
}

export async function getSellerWallet(signal?: AbortSignal): Promise<SellerWalletResponse> {
    const { data } = await api.get<SellerWalletResponse>("/api/seller/wallet", {
        signal,
        timeout: 10000,
    });
    return data;
}

export async function getSellerWalletSettlements(
    page: number,
    signal?: AbortSignal,
): Promise<SellerWalletSettlementsResponse> {
    const { data } = await api.get<SellerWalletSettlementsResponse>("/api/seller/wallet/settlements", {
        params: { page },
        signal,
        timeout: 10000,
    });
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
export async function prepareSellerOrder(orderId: string,input: PrepareSellerOrderInput): Promise<PrepareSellerOrderResponse> {
    const { data } = await api.post<PrepareSellerOrderResponse>(`/api/seller/orders/${encodeURIComponent(orderId)}/shipment`,
        input,
        {
            timeout: 15000,
        },
    );

    return data;
}

export async function getSellerOrderReturn(orderId: string, signal?: AbortSignal) {
    const { data } = await api.get<SellerOrderReturnDetail>(
        `/api/seller/orders/${encodeURIComponent(orderId)}/return-request`,
        { signal, timeout: 10000 },
    );

    return data;
}