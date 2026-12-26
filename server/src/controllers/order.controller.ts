import type { Request, Response } from "express";
import {
    completeOrder,
    OrderCompletionError,
} from "../services/order-completion.service.js";
import { listBuyerOrders } from "../services/buyer-order.service.js";
import { cancelBuyerOrder, OrderCancellationError } from "../services/order-cancellation.service.js";

const BUYER_ORDER_FILTERS = [
    "pending_confirm",
    "to_ship",
    "shipping",
    "delivered",
    "completed",
    "return_refund",
    "cancelled"
] as const;

export async function confirmReceivedOrder(
    req: Request,
    res: Response,
): Promise<void> {
    const buyer = req.authUser;

    if (!buyer) {
        res.status(401).json({
            code: "UNAUTHORIZED",
            message: "Vui lòng đăng nhập.",
        });
        return;
    }

    try {
        const result = await completeOrder({
            orderId: res.locals.orderId,
            buyerId: buyer.id,
            source: "buyer",
        });

        res.status(200).json(result);
    } catch (error) {
        if (error instanceof OrderCompletionError) {
            res.status(error.status).json({
                code: error.code,
                message: error.message,
            });
            return;
        }

        console.error("Confirm received order failed:", error);
        res.status(500).json({
            code: "ORDER_COMPLETION_FAILED",
            message: "Không thể xác nhận đã nhận hàng. Vui lòng thử lại.",
        });
    }
}

export async function getBuyerOrders(
    req: Request,
    res: Response,
): Promise<void> {
    const buyer = req.authUser;

    if (!buyer) {
        res.status(401).json({
            code: "UNAUTHORIZED",
            message: "Vui lòng đăng nhập.",
        });
        return;
    }

    const rawPage = req.query.page ?? "1";
    const rawLimit = req.query.limit ?? "10";
    const rawStatus = req.query.status;

    if (
        typeof rawPage !== "string" ||
        !/^[1-9]\d{0,5}$/.test(rawPage) ||
        typeof rawLimit !== "string" ||
        !/^[1-9]\d?$/.test(rawLimit) ||
        Number(rawLimit) > 50
    ) {
        res.status(400).json({
            code: "INVALID_ORDER_PAGINATION",
            message: "Trang không hợp lệ hoặc số đơn mỗi trang vượt quá 50.",
        });
        return;
    }
    const status = BUYER_ORDER_FILTERS.find((value) => value === rawStatus);

    if (rawStatus !== undefined && status === undefined) {
        res.status(400).json({
            code: "INVALID_ORDER_STATUS",
            message: "Trạng thái lọc đơn hàng không hợp lệ.",
        });
        return;
    }

    try {
        const result = await listBuyerOrders({
            userId: buyer.id,
            page: Number(rawPage),
            limit: Number(rawLimit),
            status,
        });

        res.status(200).json(result);
    } catch (error) {
        console.error("List buyer orders failed:", error);
        res.status(500).json({
            code: "LIST_ORDERS_FAILED",
            message: "Không thể tải danh sách đơn hàng. Vui lòng thử lại.",
        });
    }
}

export async function cancelBuyerOrderHandler(
    req: Request,
    res: Response,
): Promise<void> {
    const buyer = req.authUser;

    if (!buyer) {
        res.status(401).json({
            code: "UNAUTHORIZED",
            message: "Vui lòng đăng nhập.",
        });
        return;
    }

    const rawReason: unknown = req.body?.reason;
    const reason = typeof rawReason === "string" ? rawReason.trim() : "";

    if (!reason || reason.length > 255) {
        res.status(400).json({
            code: "INVALID_CANCEL_REASON",
            message: "Lý do hủy phải có từ 1 đến 255 ký tự.",
        });
        return;
    }

    try {
        const result = await cancelBuyerOrder({
            orderId: res.locals.orderId,
            buyerId: buyer.id,
            reason,
        });

        res.status(200).json(result);
    } catch (error) {
        if (error instanceof OrderCancellationError) {
            res.status(error.status).json({
                code: error.code,
                message: error.message,
            });
            return;
        }

        console.error("Cancel buyer order failed:", error);
        res.status(500).json({
            code: "CANCEL_ORDER_FAILED",
            message: "Không thể hủy đơn hàng. Vui lòng thử lại.",
        });
    }
}