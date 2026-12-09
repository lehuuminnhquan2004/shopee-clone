import type { Request, Response } from "express";
import {
    completeOrder,
    OrderCompletionError,
} from "../services/order-completion.service.js";
import { listBuyerOrders } from "../services/buyer-order.service.js";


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

    try {
        const result = await listBuyerOrders({
            userId: buyer.id,
            page: Number(rawPage),
            limit: Number(rawLimit),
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