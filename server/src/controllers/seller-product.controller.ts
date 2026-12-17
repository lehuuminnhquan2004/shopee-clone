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
import { prisma } from "../lib/prisma.js";
import { parseProductId } from "../validators/product-id.validator.js";

async function saveSellerProduct(
    req: Request,
    res: Response,
    editing: boolean,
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

    let draft: { id: bigint; updatedAt: Date } | undefined;
    if (editing) {
        const id = parseProductId(req.params.productId);
        const version: unknown = req.body?.updatedAt;
        const updatedAt = new Date(typeof version === "string" ? version : NaN);

        if (id === null || !Number.isFinite(updatedAt.getTime()) || updatedAt.toISOString() !== version) {
            res.status(400).json({ message: "ID hoặc phiên bản bản nháp không hợp lệ." });
            return;
        }
        draft = { id, updatedAt };
    }

    try {
        const input = parseCreateSellerProduct(req.body);
        const product = await createSellerProduct(shopId, ownerId, input, draft);
        res.status(editing ? 200 : 201).json(product);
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

        console.error("Save seller product failed:", error);
        res.status(500).json({ message: "Không thể lưu bản nháp." });
    }
}

export function createSellerProductHandler(req: Request, res: Response) {
    return saveSellerProduct(req, res, false);
}

export function updateSellerDraftHandler(req: Request, res: Response) {
    return saveSellerProduct(req, res, true);
}

export async function getSellerProductCategories(
    _req: Request,
    res: Response,
): Promise<void> {
    try {
        const categories = await prisma.category.findMany({
            where: { isActive: true },
            orderBy: [{ position: "asc" }, { id: "asc" }],
            select: {
                id: true,
                parentId: true,
                name: true,
                isLeaf: true,
            },
        });

        const byId = new Map(categories.map((category) => [category.id, category]));

        const options = categories
            .filter((category) => category.isLeaf)
            .map((category) => {
                const names = [category.name];
                const visited = new Set([category.id]);
                let parentId = category.parentId;

                while (parentId !== null && !visited.has(parentId)) {
                    const parent = byId.get(parentId);
                    if (!parent) break;

                    visited.add(parent.id);
                    names.push(parent.name);
                    parentId = parent.parentId;
                }

                return {
                    id: category.id.toString(),
                    label: names.reverse().join(" / "),
                };
            });

        options.sort((a, b) => a.label.localeCompare(b.label, "vi"));
        res.json(options);
    } catch (error) {
        console.error("Load seller product categories failed:", error);
        res.status(500).json({ message: "Không thể tải danh mục sản phẩm." });
    }
}

export async function submitSellerProductForReview(
    req: Request,
    res: Response,
): Promise<void> {
    const productId = parseProductId(req.params.productId);
    const ownerId = req.authUser?.id;
    const shopId: unknown = res.locals.shopId;

    if (productId === null) {
        res.status(400).json({ message: "ID sản phẩm không hợp lệ." });
        return;
    }

    if (ownerId === undefined || typeof shopId !== "bigint") {
        res.status(403).json({ message: "Bạn cần có shop đang hoạt động." });
        return;
    }

    try {
        const result = await prisma.product.updateMany({
            where: {
                id: productId,
                shopId,
                deletedAt: null,
                status: { in: ["draft", "rejected"] },
                shop: { ownerId, status: "active" },
            },
            data: { status: "pending_review" },
        });

        if (result.count === 0) {
            res.status(409).json({
                code: "PRODUCT_NOT_SUBMITTABLE",
                message: "Sản phẩm không còn đủ điều kiện để gửi duyệt.",
            });
            return;
        }

        res.json({ id: productId.toString(), status: "pending_review" });
    } catch (error) {
        console.error("Submit seller product for review failed:", error);
        res.status(500).json({ message: "Không thể gửi sản phẩm đi duyệt." });
    }
}
