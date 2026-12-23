import { api } from "../lib/api";
import type { BuyerOrdersResponse, BuyerOrderStatus } from "../types/buyerOrder";

export async function getBuyerOrders(page: number, status?: BuyerOrderStatus, signal?: AbortSignal) {
    const { data } = await api.get<BuyerOrdersResponse>("/api/orders", {
        params: { page,status, limit: 10 },
        signal,
    });

    return data;
}

export async function confirmReceivedOrder(orderId: string): Promise<void> {
    await api.patch(
        `/api/orders/${encodeURIComponent(orderId)}/confirm-received`,
    );
}

export async function createOrderItemReview(
    orderItemId: string,
    rating: number,
    comment: string,
): Promise<void> {
    const text = comment.trim();

    await api.post(
        `/api/orders/items/${encodeURIComponent(orderItemId)}/review`,
        {
            rating,
            ...(text ? { comment: text } : {}),
        },
    );
}