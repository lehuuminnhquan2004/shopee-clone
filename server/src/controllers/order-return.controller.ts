import type { Request, Response } from "express";
import {
    confirmReturnHandover,
    decideOrderReturn,
    inspectOrderReturn,
    getReturnWarehouseContact,
    OrderReturnError,
    processReturnForward,
    requestOrderReturn,
} from "../services/order-return.service.js";
import { ADMIN_RETURN_MAX_PAGE, listAdminOrderReturns, RETURN_TRANSPORT_PHASES } from "../services/admin-order-return-list.service.js";
import { prisma } from "../lib/prisma.js";

function readReason(value: unknown): string {
    const reason = typeof value === "string" ? value.trim() : "";

    if (!reason || reason.length > 500) {
        throw new OrderReturnError(
            400, "INVALID_RETURN_REASON", "Vui lòng nhập lý do từ 1 đến 500 ký tự.",
        );
    }

    return reason;
}
function readHandoverMethod(value: unknown): "drop_off" | "pickup" {
    if (value === "drop_off" || value === "pickup") {
        return value;
    }

    throw new OrderReturnError(
        400,
        "INVALID_RETURN_HANDOVER_METHOD",
        "Vui lòng chọn tự mang hàng đến kho hoặc để đơn vị vận chuyển đến lấy.",
    );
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
            handoverMethod: readHandoverMethod(req.body?.handoverMethod),
        });

        res.status(result.reused ? 200 : 201).json(result);
    } catch (error) {
        respondReturnError(res, error);
    }
}

export async function approveReturnRequest(_req: Request, res: Response) {
    try {
        const result = await decideOrderReturn(res.locals.orderId, { action: "approve" });
        res.json(result);
    } catch (error) {
        respondReturnError(res, error);
    }
}

export async function rejectReturnRequest(req: Request, res: Response) {
    try {
        const result = await decideOrderReturn(
            res.locals.orderId,
            {
                action: "reject",
                reason: readReason(req.body?.reason),
            }
        );
        res.json(result);
    } catch (error) {
        respondReturnError(res, error);
    }
}

export async function pickupReturnShipment(_req: Request, res: Response) {
    try {
        res.json(await confirmReturnHandover(res.locals.orderId, "pickup"));
    } catch (error) {
        respondReturnError(res, error);
    }
}

export async function receiveReturnShipment(_req: Request, res: Response) {
    try {
        res.json(await confirmReturnHandover(res.locals.orderId, "receive"));
    } catch (error) {
        respondReturnError(res, error);
    }
}

export async function inspectReturnAtWarehouse(req: Request, res: Response) {
    try {
        const passed: unknown = req.body?.passed;

        if (typeof passed !== "boolean") {
            throw new OrderReturnError(
                400,
                "INVALID_INSPECTION_RESULT",
                "Vui lòng chọn kết quả kiểm tra đạt hoặc không đạt.",
            );
        }

        const result = await inspectOrderReturn(
            res.locals.orderId,
            passed
                ? { passed: true }
                : { passed: false, reason: readReason(req.body?.reason) },
        );

        res.status(200).json(result);
    } catch (error) {
        respondReturnError(res, error);
    }
}

function handleReturnForward(action: "start" | "deliver") {
    return async (_req: Request, res: Response) => {
        try {
            const result = await processReturnForward(res.locals.orderId, action);
            res.json(result);
        } catch (error) {
            respondReturnError(res, error);
        }
    };
}

export const startReturnFromWarehouse = handleReturnForward("start");
export const deliverReturnFromWarehouse = handleReturnForward("deliver");

const ADMIN_RETURN_QUEUES = [
    "requested",
    "awaiting_return",
    "in_transit",
    "received",
    "forward",
    "all",
] as const;

export async function getAdminOrderReturns(req: Request, res: Response) {
    const rawQueue = req.query.queue ?? "requested";
    const queue = ADMIN_RETURN_QUEUES.find((value) => value === rawQueue);
    const rawPage = req.query.page ?? "1";

    if (
        queue === undefined ||
        typeof rawPage !== "string" ||
        !/^[1-9]\d{0,3}$/.test(rawPage) ||
        Number(rawPage) > ADMIN_RETURN_MAX_PAGE
    ) {
        res.status(400).json({
            code: "INVALID_ADMIN_RETURN_QUERY",
            message: "Bộ lọc hoặc số trang không hợp lệ.",
        });
        return;
    }

    try {
        res.json(await listAdminOrderReturns(queue, Number(rawPage)));
    } catch (error) {
        respondReturnError(res, error);
    }
}
export async function getSimulatedReturnShipments(req: Request, res: Response) {
    const rawPage = req.query.page ?? "1";

    const rawPhase = req.query.phase ?? "pickup";
    const phase = RETURN_TRANSPORT_PHASES.find((value) => value === rawPhase);

    if (!phase) {
        res.status(400).json({ message: "Nhóm vận đơn trả hàng không hợp lệ." });
        return;
    }

    if (
        typeof rawPage !== "string" ||
        !/^[1-9]\d{0,3}$/.test(rawPage) ||
        Number(rawPage) > ADMIN_RETURN_MAX_PAGE
    ) {
        res.status(400).json({ message: "Số trang vận đơn trả hàng không hợp lệ." });
        return;
    }

    try {
        const { returns, pagination } = await listAdminOrderReturns(
            "transport",
            Number(rawPage),
            phase,
        );
        const warehouse = getReturnWarehouseContact();
        const shipments = returns.map((row) => {
            const isInbound = row.status === "awaiting_return" || row.status === "in_transit";
            const direction = isInbound
                ? "return_pickup"
                : row.status === "refunded" ? "return_to_shop" : "return_to_buyer";
            const shipment = row.shipments.find((entry) => entry.direction === direction);
            const origin = shipment?.pickupAddress
                ? { address: shipment.pickupAddress, name: shipment.pickupContactName, phone: shipment.pickupContactPhone }
                : null;
            const action = isInbound
                ? row.status === "awaiting_return" && row.handoverMethod === "pickup" ? "pickup" : "receive"
                : shipment?.status === "in_transit" ? "forward/deliver" : "forward/start";

            return {
                orderId: row.order.id,
                orderCode: row.order.orderCode,
                shopName: row.order.shop.name,
                direction,
                action,
                trackingCode: shipment?.trackingCode ?? null,
                pickedUpAt: shipment?.pickedUpAt ?? null,
                dropOff: isInbound && row.handoverMethod === "drop_off",
                origin: isInbound ? origin : origin ?? warehouse,
                destination: isInbound ? warehouse : row.forwardRecipient,
            };
        });
        res.json({ shipments, pagination });
    } catch (error) {
        respondReturnError(res, error);
    }
}

export async function getBuyerReturnRequest(req: Request, res: Response) {
    const userId = req.authUser?.id;

    if (userId === undefined) {
        res.status(401).json({ message: "Vui lòng đăng nhập." });
        return;
    }

    try {
        const order = await prisma.order.findFirst({
            where: {
                id: res.locals.orderId,
                userId,
            },
            select: {
                orderCode: true,
                orderReturn: {
                    select: {
                        status: true,
                        reason: true,
                        rejectReason: true,
                        handoverMethod: true,
                        requestedAt: true,
                        decidedAt: true,
                        handoverDueAt: true,
                        handedOverAt: true,
                        receivedAt: true,
                        inspectedAt: true,
                        cancelledAt: true,
                        refund: {
                            select: { amount: true, createdAt: true },
                        },
                        shipments: {
                            where: {
                                direction: { in: ["return_pickup", "return_to_buyer"] },
                            },
                            select: {
                                direction: true,
                                status: true,
                                trackingCode: true,
                                pickedUpAt: true,
                                deliveredAt: true,
                            },
                        },
                    },
                },
            },
        });

        if (!order?.orderReturn) {
            res.status(404).json({
                code: "RETURN_REQUEST_NOT_FOUND",
                message: "Không tìm thấy yêu cầu trả hàng.",
            });
            return;
        }

        const { refund, ...request } = order.orderReturn;
        const warehouse = getReturnWarehouseContact();

        res.json({
            orderCode: order.orderCode,
            ...request,
            warehouseAddress: warehouse?.address ?? null,
            refund: refund
                ? {
                    amount: refund.amount.toString(),
                    createdAt: refund.createdAt.toISOString(),
                }
                : null,
        });
    } catch (error) {
        respondReturnError(res, error);
    }
}
