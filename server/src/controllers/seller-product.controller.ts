import type { Request, Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import {
    createSellerProduct,
    SellerProductError,
} from "../services/seller-product.service.js";
import {
    parseCreateSellerProduct,
    ProductValidationError,
} from "../validators/seller-product.validator.js";

export async function createSellerProductHandler(
    req: Request,
    res: Response,
): Promise<void> {
    const ownerId = req.authUser?.id;
    const shopId: unknown = res.locals.shopId;

    if (ownerId === undefined) {
        res.status(401).json({ message: "Vui lòng đăng nhập." });
        return;
    }

    if (typeof shopId !== "bigint") {
        res.status(403).json({ message: "Bạn cần có shop đang hoạt động." });
        return;
    }

    try {
        const input = parseCreateSellerProduct(req.body);
        const product = await createSellerProduct(shopId, ownerId, input);
        res.status(201).json(product);
    } catch (error) {
        if (error instanceof ProductValidationError) {
            res.status(400).json({
                code: "INVALID_PRODUCT_INPUT",
                field: error.field,
                message: error.message,
            });
            return;
        }

        if (error instanceof SellerProductError) {
            res.status(error.status).json({
                code: error.code,
                message: error.message,
            });
            return;
        }

        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {
            res.status(409).json({
                code: "PRODUCT_CONFLICT",
                message: "Dữ liệu bị trùng. Hãy kiểm tra SKU trong shop.",
            });
            return;
        }

        console.error("Create seller product failed:", error);
        res.status(500).json({ message: "Không thể tạo sản phẩm." });
    }
}