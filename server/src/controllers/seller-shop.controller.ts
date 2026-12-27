import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { toPublicUrl } from "../lib/uploadUrl.js";
import { parseSellerOrdersQuery } from "../validators/seller-order.validator.js";
import { Prisma } from "../generated/prisma/client.js";

export async function getMyShop(
    req: Request,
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

    try {
        // Chỉ tìm shop thuộc tài khoản đang đăng nhập.
        const shop = await prisma.shop.findUnique({
            where: {
                ownerId: user.id,
            },
            select: {
                id: true,
                name: true,
                slug: true,
                description: true,
                logoUrl: true,
                bannerUrl: true,
                status: true,
                isOfficial: true,
            },
        });

        // Chưa có shop là một trạng thái bình thường.
        // Client dùng kết quả này để hiển thị hướng dẫn mở shop.
        if (!shop) {
            res.status(200).json({
                shop: null,
            });
            return;
        }

        res.status(200).json({
            shop: {
                id: shop.id.toString(),
                name: shop.name,
                slug: shop.slug,
                description: shop.description,
                logoUrl: toPublicUrl(shop.logoUrl),
                bannerUrl: toPublicUrl(shop.bannerUrl),
                status: shop.status,
                isOfficial: shop.isOfficial,
            },
        });
    } catch (error) {
        console.error("Lấy thông tin shop thất bại:", error);

        res.status(500).json({
            code: "GET_MY_SHOP_FAILED",
            message: "Không thể tải thông tin shop.",
        });
    }
}

export async function getSellerOrders(
    req: Request,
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

    const parsed = parseSellerOrdersQuery(req.query);
    if (!parsed.success) {
        res.status(400).json({
            code: "INVALID_ORDER_QUERY",
            message: parsed.message,
        });
        return;
    }
    try {
        const shop = await prisma.shop.findUnique({
            where: {
                ownerId: user.id,
            },
            select: {
                id: true,
            },
        });
        if (!shop) {
            res.status(403).json({
                code: "SHOP_REQUIRED",
                message: "Bạn chưa sở hữu shop.",
            });
            return;
        }

        const { page, limit, status, preparation } = parsed.data;
        const skip = (page - 1) * limit;

        //Thêm điều kiện shopID và status cố định,
        const where: Prisma.OrderWhereInput = {
            shopId: shop.id,
        };

        if (status !== undefined) {
            where.status = status;
        }
        if (preparation === "unprocessed") {
            // Đơn chưa có shipment.
            where.shipment = {
                is: null,
            };
        } else if (preparation === "processed") {
            // Đã chuẩn bị xong, đang chờ bàn giao.
            where.shipment = {
                is: {
                    status: "created",
                },
            };
        }

        // Đếm và lấy danh sách.
        const [total, orders] = await prisma.$transaction(
            [
                prisma.order.count({
                    where,
                }),

                prisma.order.findMany({
                    where,
                    skip,
                    take: limit,
                    orderBy: [
                        { createdAt: "desc" },
                        { id: "desc" },
                    ],
                    select: {
                        id: true,
                        orderCode: true,
                        status: true,
                        receiverName: true,
                        totalAmount: true,
                        createdAt: true,

                        checkout: {
                            select: {
                                paymentMethod: true,
                            },
                        },

                        // Lấy thông tin đã lưu lúc đặt hàng.
                        items: {
                            orderBy: {
                                id: "asc",
                            },
                            select: {
                                id: true,
                                productName: true,
                                modelName: true,
                                sku: true,
                                imageUrl: true,
                                quantity: true,
                                unitPrice: true,
                                lineTotal: true,
                            },
                        },
                        shipment: {
                            select: {
                                id: true,
                                trackingCode: true,
                                carrier: true,
                                status: true,
                                handoverMethod: true,
                                createdAt: true,
                            },
                        },
                        orderReturn: {
                            select: { id: true },
                        },
                    },
                }),
            ],
            {
                isolationLevel: "RepeatableRead",
            },
        );
        res.status(200).json({
            orders: orders.map((order) => ({
                id: order.id.toString(),
                orderCode: order.orderCode,
                status: order.status,
                receiverName: order.receiverName,
                totalAmount: order.totalAmount.toString(),
                createdAt: order.createdAt.toISOString(),
                paymentMethod: order.checkout.paymentMethod,

                shipment: order.shipment
                    ? {
                        id: order.shipment.id.toString(),
                        trackingCode: order.shipment.trackingCode,
                        carrier: order.shipment.carrier,
                        status: order.shipment.status,
                        handoverMethod: order.shipment.handoverMethod,
                        createdAt: order.shipment.createdAt.toISOString(),
                    }
                    : null,

                items: order.items.map((item) => ({
                    id: item.id.toString(),
                    productName: item.productName,
                    modelName: item.modelName,
                    sku: item.sku,
                    imageUrl: toPublicUrl(item.imageUrl),
                    quantity: item.quantity,
                    unitPrice: item.unitPrice.toString(),
                    lineTotal: item.lineTotal.toString(),
                })),
                hasReturnRequest: order.orderReturn !== null,
            })),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        })
    } catch (error) {
        console.error("Lấy danh sách đơn của shop thất bại:", error);

        res.status(500).json({
            code: "GET_SELLER_ORDERS_FAILED",
            message: "Không thể tải danh sách đơn hàng.",
        });
    }
}

export async function confirmSellerOrder(
    req: Request<{ orderId: string }>,
    res: Response,
): Promise<void> {
    const user = req.authUser;

    if (!user) {
        res.status(401).json({
            code: "UNAUTHORIZED",
            message: "Vui lòng đăng nhập",
        })
        return
    }

    const rawOrderId = req.params.orderId;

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

    const orderId = BigInt(rawOrderId);

    try {
        const shop = await prisma.shop.findUnique({
            where: {
                ownerId: user.id,
            },
            select: {
                id: true,
                status: true,
            },
        });

        if (!shop) {
            res.status(403).json({
                code: "SHOP_REQUIRED",
                message: "Bạn chưa sở hữu shop.",
            });
            return;
        }

        if (shop.status !== "active") {
            res.status(403).json({
                code: "SHOP_NOT_ACTIVE",
                message: "Shop hiện không được phép xác nhận đơn.",
            });
            return;
        }

        const updatedOrders = await prisma.order.updateManyAndReturn({
            where: {
                id: orderId,
                shopId: shop.id,
                status: "pending_confirm",

                shop: {
                    ownerId: user.id,
                    status: "active",
                },
            },
            data: {
                status: "to_ship",
                confirmedAt: new Date(),
            },
            select: {
                id: true,
                orderCode: true,
                status: true,
                confirmedAt: true,
            },
        });

        const updatedOrder = updatedOrders[0];
        if (updatedOrder) {
            res.status(200).json({
                message: "Đã xác nhận đơn hàng.",
                alreadyConfirmed: false,
                order: {
                    id: updatedOrder.id.toString(),
                    orderCode: updatedOrder.orderCode,
                    status: updatedOrder.status,
                    confirmedAt:
                        updatedOrder.confirmedAt?.toISOString() ?? null,
                },
            });
            return;
        }
        // Không cập nhật được: kiểm tra đơn trong phạm vi shop.
        const existingOrder = await prisma.order.findFirst({
            where: {
                id: orderId,
                shopId: shop.id,
            },
            select: {
                id: true,
                orderCode: true,
                status: true,
                confirmedAt: true,
            },
        });

        if (!existingOrder) {
            res.status(404).json({
                code: "ORDER_NOT_FOUND",
                message: "Không tìm thấy đơn hàng của shop.",
            });
            return;
        }

        //Đơn hàng đã chuyển qua to_ship trước đó
        if (existingOrder.status === "to_ship") {
            res.status(200).json({
                message: "Đơn hàng đã được xác nhận trước đó.",
                alreadyConfirmed: true,
                order: {
                    id: existingOrder.id.toString(),
                    orderCode: existingOrder.orderCode,
                    status: existingOrder.status,
                    confirmedAt:
                        existingOrder.confirmedAt?.toISOString() ?? null,
                },
            });
            return;
        }
        res.status(409).json({
            code: "ORDER_CONFIRM_CONFLICT",
            message:
                "Không thể xác nhận đơn ở trạng thái hiện tại " +
                "hoặc quyền xử lý đã thay đổi. Vui lòng tải lại danh sách.",
        });
    } catch (error) {
        console.error("Xác nhận đơn hàng thất bại:", error);

        res.status(500).json({
            code: "CONFIRM_ORDER_FAILED",
            message:
                "Chưa thể xác định kết quả xác nhận. " +
                "Vui lòng tải lại danh sách hoặc thử lại.",
        });
    }
}

export async function getSellerOrderReturn(
    req: Request,
    res: Response,
): Promise<void> {
    const ownerId = req.authUser?.id;

    if (ownerId === undefined) {
        res.status(401).json({ message: "Vui lòng đăng nhập." });
        return;
    }

    try {
        const order = await prisma.order.findFirst({
            where: {
                id: res.locals.orderId,
                shop: { is: { ownerId } },
            },
            select: {
                orderCode: true,
                status: true,
                settlement: {
                    select: { netAmount: true, settledAt: true },
                },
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
                            where: { direction: "return_to_shop" },
                            select: {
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
                message: "Không tìm thấy yêu cầu trả hàng của đơn.",
            });
            return;
        }

        const { refund, shipments, ...request } = order.orderReturn;

        res.json({
            orderCode: order.orderCode,
            orderStatus: order.status,
            request,
            returnToShopShipment: shipments[0] ?? null,
            refund: refund
                ? {
                    amount: refund.amount.toString(),
                    createdAt: refund.createdAt.toISOString(),
                }
                : null,
            settlement: order.settlement
                ? {
                    netAmount: order.settlement.netAmount.toString(),
                    settledAt: order.settlement.settledAt.toISOString(),
                }
                : null,
        });
    } catch (error) {
        console.error("Lấy yêu cầu trả hàng của shop thất bại:", error);
        res.status(500).json({
            message: "Không thể tải yêu cầu trả hàng của đơn.",
        });
    }
}