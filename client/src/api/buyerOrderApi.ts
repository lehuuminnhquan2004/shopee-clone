import { api } from "../lib/api";
import type { BuyerOrdersResponse, BuyerOrderStatus, BuyerReturnRequestDetail } from "../types/buyerOrder";
import type { HandoverMethod } from "../types/shipment";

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
    images: File[] = [],
): Promise<void> {
    const form = new FormData();
    const text = comment.trim();

    form.append("rating", String(rating));

    if (text) form.append("comment", text);

    for (const image of images) {
        form.append("images", image);
    }

    await api.post(
        `/api/orders/items/${encodeURIComponent(orderItemId)}/review`,
        form,
    );
}

export async function cancelBuyerOrder(
    orderId: string,
    reason: string,
): Promise<void> {
    await api.patch(`/api/orders/${encodeURIComponent(orderId)}/cancel`,
        { reason: reason.trim() },
    );
}

export async function requestBuyerOrderReturn(
    orderId: string,
    input: { reason: string; handoverMethod: HandoverMethod },
): Promise<void> {
    await api.post(
        `/api/orders/${encodeURIComponent(orderId)}/return-request`,
        {
            reason: input.reason.trim(),
            handoverMethod: input.handoverMethod,
        },
    );
}

export async function getBuyerReturnRequest(orderId: string, signal?: AbortSignal) {
    const { data } = await api.get<BuyerReturnRequestDetail>(
        `/api/orders/${encodeURIComponent(orderId)}/return-request`,
        { signal, timeout: 10000 },
    );
    return data;
}