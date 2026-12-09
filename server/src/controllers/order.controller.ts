import type { Request, Response } from "express";
import {
    completeOrder,
    OrderCompletionError,
} from "../services/order-completion.service.js";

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