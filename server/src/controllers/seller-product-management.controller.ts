import type { Request, Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { parsePositiveInteger } from "../validators/seller-order.validator.js";
import {
    getSellerProductDetail,
    listSellerProducts,
    SellerProductError,
    setSellerModelVisibility,
    setSellerProductVisibility,
    softDeleteSellerProduct,
    updateSellerModelCommerce,
} from "../services/seller-product.service.js";
import { parseProductId } from "../validators/product-id.validator.js";
import { parseSellerModelCommerce, ProductValidationError } from "../validators/seller-product.validator.js";
import { getLatestSellerProductRevision, saveSellerProductRevision, withdrawSellerProductRevision } from "../services/seller-product-revision.service.js";
import { parseSaveSellerProductRevision, parseSellerProductRevisionVersion } from "../validators/seller-product-revision.validator.js";

const SELLER_PRODUCT_STATUSES = [
    "draft",
    "pending_review",
    "rejected",
    "active",
    "hidden",
    "banned",
] as const;


async function findOwnedShop(req: Request, res: Response) {
    const ownerId = req.authUser?.id;

    if (ownerId === undefined) {
        res.status(401).json({ message: "Vui lòng đăng nhập." });
        return null;
    }

    const shop = await prisma.shop.findUnique({
        where: { ownerId },
        select: { id: true },
    });

    if (!shop) {
        res.status(403).json({ message: "Bạn chưa sở hữu shop." });
    }

    return shop;
}

export async function getSellerProducts(req: Request, res: Response): Promise<void> {
    const page = parsePositiveInteger(req.query.page, 1, 1000);
    const limit = parsePositiveInteger(req.query.limit, 20, 50);

    if (page === null || limit === null) {
        res.status(400).json({ message: "Trang hoặc số sản phẩm mỗi trang không hợp lệ." });
        return;
    }

    const rawStatus = req.query.status;
    const status = SELLER_PRODUCT_STATUSES.find((value) => value === rawStatus);

    if (rawStatus !== undefined && status === undefined) {
        res.status(400).json({ message: "Trạng thái sản phẩm không hợp lệ." });
        return;
    }

    try {
        const shop = await findOwnedShop(req, res);
        if (!shop) return;

        const result = await listSellerProducts(shop.id, page, limit, status);
        res.json(result);
    } catch (error) {
        console.error("Lấy danh sách sản phẩm của shop thất bại:", error);
        res.status(500).json({ message: "Không thể tải danh sách sản phẩm." });
    }
}

export async function getSellerProduct(
    req: Request,
    res: Response,
): Promise<void> {
    const productId = parseProductId(req.params.productId);

    if (productId === null) {
        res.status(400).json({ message: "ID sản phẩm không hợp lệ." });
        return;
    }

    try {
        const shop = await findOwnedShop(req, res);
        if (!shop) return;

        const product = await getSellerProductDetail(shop.id, productId);

        if (!product) {
            res.status(404).json({ message: "Không tìm thấy sản phẩm." });
            return;
        }

        res.json(product);
    } catch (error) {
        console.error("Lấy chi tiết sản phẩm của shop thất bại:", error);
        res.status(500).json({ message: "Không thể tải chi tiết sản phẩm." });
    }
}

function readSellerProductTarget(req: Request, res: Response) {
    const productId = parseProductId(req.params.productId);

    if (productId === null) {
        res.status(400).json({ message: "ID sản phẩm không hợp lệ." });
        return null;
    }

    const ownerId = req.authUser?.id;
    const shopId: unknown = res.locals.shopId;

    if (ownerId === undefined) {
        res.status(401).json({ message: "Vui lòng đăng nhập." });
        return null;
    }

    if (typeof shopId !== "bigint") {
        res.status(403).json({ message: "Bạn cần có shop đang hoạt động." });
        return null;
    }

    return { productId, shopId, ownerId };
}

function respondProductMutationError(
    res: Response,
    error: unknown,
    fallback: string,
) {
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

    console.error(fallback, error);
    res.status(500).json({ message: fallback });
}

export async function updateSellerProductVisibility(
    req: Request,
    res: Response,
): Promise<void> {
    const target = readSellerProductTarget(req, res);
    if (!target) return;

    const action: unknown = req.body?.action;

    if (action !== "hide" && action !== "show") {
        res.status(400).json({ message: "Thao tác phải là hide hoặc show." });
        return;
    }

    try {
        const product = await setSellerProductVisibility(target, action);
        res.json(product);
    } catch (error) {
        respondProductMutationError(res, error, "Không thể đổi trạng thái sản phẩm.");
    }
}

export async function deleteSellerProduct(
    req: Request,
    res: Response,
): Promise<void> {
    const target = readSellerProductTarget(req, res);
    if (!target) return;

    try {
        await softDeleteSellerProduct(target);
        res.status(204).end();
    } catch (error) {
        respondProductMutationError(res, error, "Không thể xóa sản phẩm.");
    }
}

export async function updateSellerModelVisibility(req: Request, res: Response): Promise<void> {
    const target = readSellerProductTarget(req, res);
    if (!target) return;

    const modelId = parseProductId(req.params.modelId);
    if (modelId === null) {
        res.status(400).json({
            code: "INVALID_MODEL_ID",
            message: "ID biến thể không hợp lệ.",
        });
        return;
    }

    const action: unknown = req.body?.action;
    if (action !== "hide" && action !== "show") {
        res.status(400).json({ message: "Thao tác phải là hide hoặc show." });
        return;
    }

    try {
        res.json(await setSellerModelVisibility(target, modelId, action));
    } catch (error) {
        respondProductMutationError(res, error, "Không thể đổi trạng thái biến thể.");
    }
}

export async function patchSellerModelCommerce(req: Request, res: Response): Promise<void> {
    const target = readSellerProductTarget(req, res);
    if (!target) return;

    const modelId = parseProductId(req.params.modelId);

    if (modelId === null) {
        res.status(400).json({
            code: "INVALID_MODEL_ID",
            message: "ID biến thể không hợp lệ.",
        });
        return;
    }
    try {
        const input = parseSellerModelCommerce(req.body);
        const model = await updateSellerModelCommerce(target, modelId, input);
        res.json({ model });
    } catch (error) {
        if (error instanceof ProductValidationError) {
            res.status(400).json({
                code: "INVALID_PRODUCT_INPUT",
                field: error.field,
                message: error.message,
            });
            return;
        }

        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {
            res.status(409).json({
                code: "SKU_ALREADY_EXISTS",
                field: "sku",
                message: "SKU này đã được sử dụng bởi một biến thể trong shop.",
            });
            return;
        }

        respondProductMutationError(res, error, "Không thể cập nhật giá, tồn kho và SKU.");
    }
}

//Bản sửa đổi cần chờ duyệt

export async function getSellerProductRevision(req: Request, res: Response): Promise<void> {
    const target = readSellerProductTarget(req, res);

    if (!target) return

    try {
        const revision = await getLatestSellerProductRevision(target)
        res.json({ revision })
    } catch (error) {
        respondProductMutationError(res, error, "Không thể tải bản chỉnh sửa")
    }
}

export async function submitSellerProductRevision(req: Request, res: Response): Promise<void> {
    const target = readSellerProductTarget(req, res);
    if (!target) return;

    try {
        const input = parseSaveSellerProductRevision(req.body);
        const { revision, created } = await saveSellerProductRevision(target, input);
        res.status(created ? 201 : 200).json({ revision });
    } catch (error) {
        respondProductMutationError(res, error, "Không thể gửi bản sửa.");
    }
}

export async function withdrawSellerProductRevisionHandler(req: Request, res: Response): Promise<void> {
    const target = readSellerProductTarget(req, res);
    if (!target) return;

    const revisionId = parseProductId(req.params.revisionId);
    if (revisionId === null) {
        res.status(400).json({ message: "ID bản sửa không hợp lệ." });
        return;
    }

    try {
        const version = parseSellerProductRevisionVersion(req.body?.version);
        const revision = await withdrawSellerProductRevision(target, revisionId, version);
        res.json({ revision });
    } catch (error) {
        respondProductMutationError(res, error, "Không thể rút bản sửa.");
    }
}