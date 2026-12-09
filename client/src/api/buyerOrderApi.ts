import { api } from "../lib/api";
import type { BuyerOrdersResponse } from "../types/buyerOrder";

export async function getBuyerOrders(page: number, signal?: AbortSignal) {
    const { data } = await api.get<BuyerOrdersResponse>("/api/orders", {
        params: { page, limit: 10 },
        signal,
    });

    return data;
}