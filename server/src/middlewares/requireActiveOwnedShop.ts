import type { NextFunction, Request, Response } from "express";
import { prisma } from "../lib/prisma.js";

export async function requireActiveOwnedShop(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    const userId = req.authUser?.id;

    if (userId === undefined) {
        res.status(401).json({
            code: "UNAUTHORIZED",
            message: "Vui lòng đăng nhập.",
        });
        return;
    }

    try {
        const shop = await prisma.shop.findUnique({
            where: { ownerId: userId },
            select: { id: true, status: true },
        });

        if (!shop || shop.status !== "active") {
            res.status(403).json({
                code: "ACTIVE_SHOP_REQUIRED",
                message: "Bạn cần có shop đang hoạt động để thực hiện thao tác này.",
            });
            return;
        }

        res.locals.shopId = shop.id;
    } catch (error) {
        next(error);
        return;
    }

    next();
}