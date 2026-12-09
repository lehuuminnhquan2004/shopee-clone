import type { NextFunction, Request, Response } from "express";

const MAX_ORDER_ID = 9_223_372_036_854_775_807n;

export function validateConfirmReceivedOrderId(
    req: Request,
    res: Response,
    next: NextFunction,
): void {
    const rawOrderId = req.params.orderId;

    if (
        typeof rawOrderId !== "string" ||
        !/^[1-9]\d{0,18}$/.test(rawOrderId) ||
        BigInt(rawOrderId) > MAX_ORDER_ID
    ) {
        res.status(400).json({
            code: "INVALID_ORDER_ID",
            message: "ID đơn hàng không hợp lệ.",
        });
        return;
    }

    res.locals.orderId = BigInt(rawOrderId);
    next();
}