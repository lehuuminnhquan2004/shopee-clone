import type { Request, Response } from "express";
import { parseCreateShipmentInput } from "../validators/shipment.validator.js";
import {
    createSellerShipment,
    ShipmentError,
} from "../services/shipment.service.js";

export async function prepareSellerOrder(
    req: Request<{ orderId: string }>,
    res: Response,
): Promise<void> {
    const user = req.authUser;
    if (!user) {
        res.status(401).json({
            code: "UNAUTHORIZED",
            message: "Vui lòng đăng nhập.",
        });
        return;
    }

    const rawOrderId = req.params.orderId;

    // Kiểm tra định dạng trước khi chuyển sang bigint.
    if (
        typeof rawOrderId !== "string" ||
        !/^[1-9]\d{0,18}$/.test(rawOrderId) ||
        BigInt(rawOrderId) > 9223372036854775807n
    ) {
        res.status(400).json({
            code: "INVALID_ORDER_ID",
            message: "ID đơn hàng không hợp lệ.",
        });
        return;
    }

    const parsed = parseCreateShipmentInput(req.body);

    if (!parsed.success) {
        res.status(400).json({
            code: "INVALID_SHIPMENT_INPUT",
            message: parsed.message,
        });
        return;
    }

    try {
        const result = await createSellerShipment(
            user.id,
            BigInt(rawOrderId),
            parsed.data,
        );
        res.status(result.reused ? 200 : 201).json({
            message: result.reused
                ? "Đơn hàng đã được chuẩn bị trước đó."
                : "Đơn hàng đã sẵn sàng bàn giao.",
            reused: result.reused,
            shipment: result.shipment,
        });
    } catch (error) {
        if (error instanceof ShipmentError) {
            res.status(error.status).json({
                code: error.code,
                message: error.message,
            });
            return;
        }
        console.error("Chuẩn bị đơn hàng thất bại:", error);

        res.status(500).json({
            code: "PREPARE_ORDER_FAILED",
            message:
                "Chưa thể xác định kết quả chuẩn bị đơn. " +
                "Vui lòng tải lại hoặc thử lại với cùng cách bàn giao.",
        });
    }
}
