import type { Request, Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";

const SETTLEMENT_PAGE_SIZE = 10;

async function findOwnedShop(req: Request, res: Response) {
    const ownerId = req.authUser?.id;

    if (ownerId === undefined) {
        res.status(401).json({
            code: "UNAUTHORIZED",
            message: "Vui lòng đăng nhập.",
        });
        return null;
    }

    const shop = await prisma.shop.findUnique({
        where: { ownerId },
        select: { id: true },
    });

    if (!shop) {
        res.status(403).json({
            code: "SHOP_REQUIRED",
            message: "Bạn chưa sở hữu shop.",
        });
    }

    return shop;
}

export async function getSellerWallet(req: Request, res: Response): Promise<void> {
    try {
        const shop = await findOwnedShop(req, res);
        if (!shop) return;

        const wallet = await prisma.shopWallet.findUnique({
            where: { shopId: shop.id },
            select: { balance: true },
        });

        res.json({ balance: (wallet?.balance ?? 0n).toString() });
    } catch (error) {
        console.error("Lấy số dư ví shop thất bại:", error);
        res.status(500).json({ message: "Không thể tải số dư ví shop." });
    }
}

export async function getSellerWalletSettlements(
    req: Request,
    res: Response,
): Promise<void> {
    const rawPage = req.query.page ?? "1";

    if (typeof rawPage !== "string" || !/^[1-9]\d{0,8}$/.test(rawPage)) {
        res.status(400).json({ message: "Số trang không hợp lệ." });
        return;
    }

    const requestedPage = Number(rawPage);

    try {
        const shop = await findOwnedShop(req, res);
        if (!shop) return;

        const where = { shopId: shop.id };
        const result = await prisma.$transaction(async (tx) => {
            const totalSettlements = await tx.orderSettlement.count({ where });
            const totalPages = Math.ceil(totalSettlements / SETTLEMENT_PAGE_SIZE);
            const page = Math.min(requestedPage, Math.max(1, totalPages));

            const settlements = await tx.orderSettlement.findMany({
                where,
                orderBy: [{ settledAt: "desc" }, { id: "desc" }],
                skip: (page - 1) * SETTLEMENT_PAGE_SIZE,
                take: SETTLEMENT_PAGE_SIZE,
                select: {
                    id: true,
                    grossAmount: true,
                    platformFee: true,
                    netAmount: true,
                    source: true,
                    settledAt: true,
                    order: { select: { orderCode: true } },
                },
            });

            return {
                totalSettlements,
                settlements: settlements.map(({ order, ...settlement }) => ({
                    id: settlement.id.toString(),
                    orderCode: order.orderCode,
                    grossAmount: settlement.grossAmount.toString(),
                    platformFee: settlement.platformFee.toString(),
                    netAmount: settlement.netAmount.toString(),
                    source: settlement.source,
                    settledAt: settlement.settledAt.toISOString(),
                })),
                pagination: { page, totalPages },
            };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

        res.json(result);
    } catch (error) {
        console.error("Lấy lịch sử tất toán thất bại:", error);
        res.status(500).json({ message: "Không thể tải lịch sử tất toán." });
    }
}
