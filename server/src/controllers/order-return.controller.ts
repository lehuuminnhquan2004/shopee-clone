import type { Request, Response } from "express";
import {
    OrderReturnError,
    requestOrderReturn,
} from "../services/order-return.service.js";

function readReason(value: unknown): string {
    const reason = typeof value === "string" ? value.trim() : "";

    if (!reason || reason.length > 500) {
        throw new OrderReturnError(
            400, "INVALID_RETURN_REASON", "Vui lòng nhập lý do từ 1 đến 500 ký tự.",
        );
    }

    return reason;
}

function respondReturnError(res: Response, error: unknown): void {
    if (error instanceof OrderReturnError) {
        res.status(error.status).json({ code: error.code, message: error.message });
        return;
    }

    console.error("Order return failed:", error);
    res.status(500).json({
        code: "ORDER_RETURN_FAILED",
        message: "Không thể xử lý yêu cầu trả hàng. Vui lòng thử lại.",
    });
}

export async function createBuyerReturnRequest(req: Request, res: Response) {
    const buyer = req.authUser;

    if (!buyer) {
        res.status(401).json({ code: "UNAUTHORIZED", message: "Vui lòng đăng nhập." });
        return;
    }

    try {
        const result = await requestOrderReturn({
            orderId: res.locals.orderId,
            buyerId: buyer.id,
            reason: readReason(req.body?.reason),
        });

        res.status(result.reused ? 200 : 201).json(result);
    } catch (error) {
        respondReturnError(res, error);
    }
}