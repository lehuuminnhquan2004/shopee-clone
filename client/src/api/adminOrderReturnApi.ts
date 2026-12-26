import { api } from "../lib/api";
import type {
    AdminOrderReturnsResponse,
    AdminReturnQueue,
} from "../types/orderReturn";

export async function getAdminOrderReturns(
    queue: AdminReturnQueue,
    page: number,
    signal?: AbortSignal,
) {
    const { data } = await api.get<AdminOrderReturnsResponse>(
        "/api/admin/order-returns",
        { params: { queue, page }, signal },
    );

    return data;
}

export type AdminReturnAction =
    | { path: "approve" | "pickup" | "receive" }
    | { path: "forward/prepare" | "forward/pickup" | "forward/deliver" }
    | { path: "reject"; body: { reason: string } }
    | { path: "inspect"; body: { passed: true } | { passed: false; reason: string } };

export async function updateAdminOrderReturn(
    orderId: string,
    action: AdminReturnAction,
) {
    const { data } = await api.patch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/return-request/${action.path}`,
        "body" in action ? action.body : undefined,
    );

    return data;
}