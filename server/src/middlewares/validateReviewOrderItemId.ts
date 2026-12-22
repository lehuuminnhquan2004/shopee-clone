import type { NextFunction, Request, Response } from "express";

const MAX_ORDER_ITEM_ID = 9_223_372_036_854_775_807n;

export function validateReviewOrderItemId(
    req: Request,
    res: Response,
    next: NextFunction,
): void {
    const rawOrderId = req.params.orderItemId;

    if (
        typeof rawOrderId !== "string" ||
        !/^[1-9]\d{0,18}$/.test(rawOrderId) ||
        BigInt(rawOrderId) > MAX_ORDER_ITEM_ID
    ) {
        res.status(400).json({
            code: "INVALID_ORDER_ITEM_ID",
            message: "ID dòng sản phẩm trong đơn không hợp lệ.",
        });
        return;
    }

    res.locals.orderItemId = BigInt(rawOrderId);
    next();
}