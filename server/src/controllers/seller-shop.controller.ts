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

        const { page, limit, status } = parsed.data;
        const skip = (page - 1) * limit;

        //Thêm điều kiện shopID và status cố định,
        const where: Prisma.OrderWhereInput = {
            shopId: shop.id,
        };

        if (status !== undefined) {
            where.status = status;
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
            })),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        })
    }catch (error) {
            console.error("Lấy danh sách đơn của shop thất bại:", error);

            res.status(500).json({
                code: "GET_SELLER_ORDERS_FAILED",
                message: "Không thể tải danh sách đơn hàng.",
            });
    }
}