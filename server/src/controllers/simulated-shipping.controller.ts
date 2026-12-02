import type { Request, Response } from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
    parsePendingShipmentsQuery,
} from "../validators/simulated-shipping.validator.js";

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