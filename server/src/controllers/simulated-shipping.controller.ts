import type { Request, Response } from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
    parsePendingShipmentsQuery,
} from "../validators/simulated-shipping.validator.js";
import { confirmSimulatedPickup } from "../services/simulated-shipping.service.js";
import { ShipmentError } from "../services/shipment.service.js";

export async function getPendingShipments(
    req: Request,
    res: Response,
): Promise<void> {
    const parsed = parsePendingShipmentsQuery(req.query);

    if (!parsed.success) {
        res.status(400).json({
            code: "INVALID_SHIPMENT_QUERY",
            message: parsed.message,
        });
        return;
    }

    const { page, limit } = parsed.data;

    const where: Prisma.ShipmentWhereInput = {
        carrier: "SIMULATED",
        status: "created",
        order: {
            is: {
                status: "to_ship",
            },
        },
    };

    try {
        const [total, shipments] = await prisma.$transaction(
            [
                prisma.shipment.count({ where }),

                prisma.shipment.findMany({
                    where,
                    skip: (page - 1) * limit,
                    take: limit,
                    orderBy: [
                        { createdAt: "asc" },
                        { id: "asc" },
                    ],
                    select: {
                        id: true,
                        trackingCode: true,
                        carrier: true,
                        status: true,
                        handoverMethod: true,
                        pickupAddress: true,
                        pickupContactName: true,
                        pickupContactPhone: true,
                        createdAt: true,
                        order: {
                            select: {
                                id: true,
                                orderCode: true,
                                status: true,
                                shop: {
                                    select: {
                                        id: true,
                                        name: true,
                                    },
                                },
                            },
                        },
                    },
                }),
            ],
            {
                isolationLevel: "RepeatableRead",
            },
        );

        res.status(200).json({
            shipments: shipments.map((shipment) => ({
                id: shipment.id.toString(),
                trackingCode: shipment.trackingCode,
                carrier: shipment.carrier,
                status: shipment.status,
                handoverMethod: shipment.handoverMethod,
                pickupAddress: shipment.pickupAddress,
                pickupContactName: shipment.pickupContactName,
                pickupContactPhone: shipment.pickupContactPhone,
                createdAt: shipment.createdAt.toISOString(),
                order: {
                    id: shipment.order.id.toString(),
                    orderCode: shipment.order.orderCode,
                    status: shipment.order.status,
                    shop: {
                        id: shipment.order.shop.id.toString(),
                        name: shipment.order.shop.name,
                    },
                },
            })),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        console.error("Lấy vận đơn chờ nhận hàng thất bại:", error);

        res.status(500).json({
            code: "GET_PENDING_SHIPMENTS_FAILED",
            message: "Không thể tải danh sách vận đơn chờ nhận hàng.",
        });
    }
}

export async function pickupSimulatedShipment(
    req: Request<{ shipmentId: string }>,
    res: Response,
): Promise<void> {
    const rawShipmentId = req.params.shipmentId;

    if (
        typeof rawShipmentId !== "string" ||
        !/^[1-9]\d{0,18}$/.test(rawShipmentId) ||
        BigInt(rawShipmentId) > 9223372036854775807n
    ) {
        res.status(400).json({
            code: "INVALID_SHIPMENT_ID",
            message: "ID vận đơn không hợp lệ.",
        });
        return;
    }

    try {
        const result = await confirmSimulatedPickup(
            BigInt(rawShipmentId),
        );

        res.status(200).json({
            message: result.reused
                ? "Vận đơn đã được xác nhận nhận hàng trước đó."
                : "Đã xác nhận đơn vị vận chuyển nhận hàng.",
            reused: result.reused,
            shipment: result.shipment,
            order: result.order,
        });
    } catch (error) {
        if (error instanceof ShipmentError) {
            res.status(error.status).json({
                code: error.code,
                message: error.message,
            });
            return;
        }

        console.error("Xác nhận nhận hàng thất bại:", error);

        res.status(500).json({
            code: "CONFIRM_PICKUP_FAILED",
            message:
                "Chưa thể xác định kết quả nhận hàng. " +
                "Vui lòng tải lại hoặc thử lại với cùng vận đơn.",
        });
    }
}