import type { Request, Response } from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
    parseShipmentsPaginationQuery,
} from "../validators/simulated-shipping.validator.js";
import { confirmSimulatedDelivery, confirmSimulatedPickup } from "../services/simulated-shipping.service.js";
import { ShipmentError } from "../services/shipment.service.js";
import { compressDeliveryProof } from "../lib/compressDeliveryProof.js";
import { removeDeliveryProofSafely, saveDeliveryProof } from "../lib/deliveryProofStorage.js";

export async function getPendingShipments(
    req: Request,
    res: Response,
): Promise<void> {
    const parsed = parseShipmentsPaginationQuery(req.query);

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
        direction: "delivery",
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
                                receiverName: true,
                                receiverPhone: true,
                                shippingAddress: true,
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
            shipments: shipments.map((shipment) => {
                const order = shipment.order;
                if (!order) {
                    throw new Error(`Vận đơn ${shipment.id} thiếu đơn hàng.`);
                }

                return {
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
                        id: order.id.toString(),
                        orderCode: order.orderCode,
                        status: order.status,
                        receiverName: order.receiverName,
                        receiverPhone: order.receiverPhone,
                        shippingAddress: order.shippingAddress,
                        shop: {
                            id: order.shop.id.toString(),
                            name: order.shop.name,
                        },
                    },
                };
            }),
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

//Giao hàng thành công
export async function deliverSimulatedShipment(
    req: Request<{ shipmentId: string }>,
    res: Response,
): Promise<void> {
    // Route phải chạy validateDeliveryShipmentId trước controller.
    const shipmentId = BigInt(req.params.shipmentId);
    const file = req.file;

    if (!file) {
        res.status(400).json({
            code: "PROOF_IMAGE_REQUIRED",
            message: "Vui lòng gửi một ảnh JPEG, PNG hoặc WebP bằng field proofImage.",
        });
        return;
    }

    let compressedImage: Buffer;

    try {
        compressedImage = await compressDeliveryProof(file.buffer);
    } catch (error) {
        console.error("Xử lý ảnh giao hàng thất bại:", error);

        res.status(400).json({
            code: "INVALID_PROOF_IMAGE",
            message:
                "Không thể xử lý ảnh. Hãy chọn ảnh tĩnh JPEG, PNG " +
                "hoặc WebP không quá 20 MB và 40 megapixel.",
        });
        return;
    }

    let proofImageKey: string;

    try {
        proofImageKey = await saveDeliveryProof(compressedImage);
    } catch (error) {
        console.error("Lưu ảnh giao hàng thất bại:", error);

        res.status(500).json({
            code: "SAVE_PROOF_IMAGE_FAILED",
            message: "Không thể lưu ảnh giao hàng. Vui lòng thử lại.",
        });
        return;
    }

    let result: Awaited<ReturnType<typeof confirmSimulatedDelivery>>;

    try {
        result = await confirmSimulatedDelivery(
            shipmentId,
            proofImageKey,
        );
    } catch (error) {
        if (error instanceof ShipmentError) {
            // Các ShipmentError hiện tại được ném trước phần UPDATE.
            // Ảnh mới chưa được gắn vào vận đơn.
            await removeDeliveryProofSafely(proofImageKey);

            res.status(error.status).json({
                code: error.code,
                message: error.message,
            });
            return;
        }

        // Có thể chưa xác định được kết quả commit.
        // Giữ ảnh để tránh xóa file mà database đã tham chiếu.
        console.error(
            "Chưa xác định được kết quả giao hàng:",
            {
                shipmentId: shipmentId.toString(),
                proofImageKey,
            },
            error,
        );

        res.status(500).json({
            code: "CONFIRM_DELIVERY_FAILED",
            message:
                "Chưa thể xác định kết quả giao hàng. " +
                "Vui lòng tải lại hoặc thử lại với cùng vận đơn.",
        });
        return;
    }

    // Request lặp: giữ ảnh cũ, dọn ảnh mới không được sử dụng.
    if (
        result.reused &&
        result.shipment.proofImageUrl !== proofImageKey
    ) {
        await removeDeliveryProofSafely(proofImageKey);
    }

    res.status(200).json({
        message: result.reused
            ? "Vận đơn đã được xác nhận giao thành công trước đó."
            : "Đã xác nhận giao hàng thành công.",
        reused: result.reused,
        shipment: result.shipment,
        order: result.order,
    });
}

//lấy danh sách đơn đang giao
export async function getShippingShipments(
    req: Request,
    res: Response,
): Promise<void> {
    const parsed = parseShipmentsPaginationQuery(req.query);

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
        status: {
            in: ["picked_up", "in_transit"],
        },
        order: {
            is: {
                status: "shipping",
            },
        },
        direction: "delivery",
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
                        { pickedUpAt: "asc" },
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
                        pickedUpAt: true,
                        order: {
                            select: {
                                id: true,
                                orderCode: true,
                                status: true,
                                receiverName: true,
                                receiverPhone: true,
                                shippingAddress: true,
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
            shipments: shipments.map((shipment) => {
                const order = shipment.order
                if (!order) {
                    throw new Error(`Vận đơn ${shipment.id} thiếu đơn hàng.`);
                }
                return ({
                    id: shipment.id.toString(),
                    trackingCode: shipment.trackingCode,
                    carrier: shipment.carrier,
                    status: shipment.status,
                    handoverMethod: shipment.handoverMethod,
                    pickupAddress: shipment.pickupAddress,
                    pickupContactName: shipment.pickupContactName,
                    pickupContactPhone: shipment.pickupContactPhone,
                    pickedUpAt:
                        shipment.pickedUpAt?.toISOString() ?? null,
                    order: {
                        id: order.id.toString(),
                        orderCode: order.orderCode,
                        status: order.status,
                        receiverName: order.receiverName,
                        receiverPhone: order.receiverPhone,
                        shippingAddress: order.shippingAddress,
                        shop: {
                            id: order.shop.id.toString(),
                            name: order.shop.name,
                        },
                    },
                })
            }),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        console.error("Lấy vận đơn đang giao thất bại:", error);

        res.status(500).json({
            code: "GET_SHIPPING_SHIPMENTS_FAILED",
            message: "Không thể tải danh sách vận đơn đang giao.",
        });
    }
}
