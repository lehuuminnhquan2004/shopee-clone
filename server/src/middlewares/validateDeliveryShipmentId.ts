import type { Request, Response, NextFunction } from "express";

export function validateDeliveryShipmentId(
    req: Request<{ shipmentId: string }>,
    res: Response,
    next: NextFunction,
): void {
    const rawId = req.params.shipmentId;

    if (
        typeof rawId !== "string" ||
        !/^[1-9]\d{0,18}$/.test(rawId) ||
        BigInt(rawId) > 9223372036854775807n
    ) {
        res.status(400).json({
            code: "INVALID_SHIPMENT_ID",
            message: "ID vận đơn không hợp lệ.",
        });
        return;
    }

    next();
}