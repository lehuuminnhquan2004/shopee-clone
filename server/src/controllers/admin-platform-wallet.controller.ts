import type { Request, Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";

const REVENUE_PAGE_SIZE = 10;
const revenueWhere = { platformFee: { gt: 0n } } satisfies Prisma.OrderSettlementWhereInput;

export async function getPlatformRevenue(_req: Request, res: Response): Promise<void> {
    try {
        const { _sum } = await prisma.orderSettlement.aggregate({
            where: revenueWhere,
            _sum: { platformFee: true },
        });

        res.json({ totalRevenue: (_sum.platformFee ?? 0n).toString() });
    } catch (error) {
        console.error("Lấy tổng phí sàn thất bại:", error);
        res.status(500).json({ message: "Không thể tải tổng phí sàn đã thu." });
    }
}

export async function getPlatformRevenueHistory(req: Request, res: Response): Promise<void> {
    const rawPage = req.query.page ?? "1";

    if (typeof rawPage !== "string" || !/^[1-9]\d{0,8}$/.test(rawPage)) {
        res.status(400).json({ message: "Số trang không hợp lệ." });
        return;
    }

    try {
        const requestedPage = Number(rawPage);
        const result = await prisma.$transaction(async (tx) => {
            const total = await tx.orderSettlement.count({ where: revenueWhere });
            const totalPages = Math.ceil(total / REVENUE_PAGE_SIZE);
            const page = Math.min(requestedPage, Math.max(1, totalPages));

            const rows = await tx.orderSettlement.findMany({
                where: revenueWhere,
                orderBy: [{ settledAt: "desc" }, { id: "desc" }],
                skip: (page - 1) * REVENUE_PAGE_SIZE,
                take: REVENUE_PAGE_SIZE,
                select: {
                    id: true,
                    grossAmount: true,
                    platformFee: true,
                    netAmount: true,
                    settledAt: true,
                    order: { select: { orderCode: true } },
                    shop: { select: { name: true } },
                },
            });

            return {
                total,
                settlements: rows.map((row) => ({
                    id: row.id.toString(),
                    orderCode: row.order.orderCode,
                    shopName: row.shop.name,
                    grossAmount: row.grossAmount.toString(),
                    platformFee: row.platformFee.toString(),
                    netAmount: row.netAmount.toString(),
                    settledAt: row.settledAt.toISOString(),
                })),
                pagination: { page, totalPages },
            };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

        res.json(result);
    } catch (error) {
        console.error("Lấy lịch sử thu phí sàn thất bại:", error);
        res.status(500).json({ message: "Không thể tải lịch sử thu phí sàn." });
    }
}
