import { Request, Response } from "express";
import { parseProductId } from "../validators/product-id.validator.js";
import { parseSellerProductRevisionVersion } from "../validators/seller-product-revision.validator.js";
import { decideProductRevision, getAdminProductRevisionDetail, listPendingProductRevisions, RevisionDecision } from "../services/admin-product-revision.service.js";
import { ProductValidationError, readText } from "../validators/seller-product.validator.js";
import { SellerProductError } from "../services/seller-product.service.js";
import { parsePositiveInteger } from "../validators/seller-order.validator.js";

export async function listPendingRevisionsHandler(req: Request, res: Response): Promise<void> {
    try {
        const page = parsePositiveInteger(req.query.page, 1, 1000);
        const limit = parsePositiveInteger(req.query.limit, 20, 50);

        if (page === null || limit === null) {
            res.status(400).json({
                code: "INVALID_PAGINATION",
                field: page === null ? "page" : "limit",
                message: page === null
                    ? "Trang phải là số nguyên từ 1 đến 1000."
                    : "Số bản sửa mỗi trang phải là số nguyên từ 1 đến 50.",
            });
            return;
        }

        res.json(await listPendingProductRevisions(page, limit));
    } catch (error) {
        if (error instanceof ProductValidationError) {
            res.status(400).json({ field: error.field, message: error.message });
            return;
        }
        console.error("Lấy danh sách bản sửa thất bại:", error);
        res.status(500).json({ message: "Không thể tải danh sách bản sửa." });
    }
}

export async function getRevisionDetailHandler(req: Request, res: Response): Promise<void> {
    const revisionId = parseProductId(req.params.revisionId);
    if (revisionId === null) {
        res.status(400).json({ message: "ID bản sửa không hợp lệ." });
        return;
    }

    try {
        res.json(await getAdminProductRevisionDetail(revisionId));
    } catch (error) {
        if (error instanceof SellerProductError) {
            res.status(error.status).json({ code: error.code, message: error.message });
            return;
        }
        // Payload đã lưu trong DB không qua được validator
        if (error instanceof ProductValidationError) {
            res.status(409).json({
                code: "PRODUCT_REVISION_INVALID",
                message: "Bản sửa không hợp lệ. Seller cần gửi lại.",
            });
            return;
        }
        console.error("Lấy chi tiết bản sửa thất bại:", error);
        res.status(500).json({ message: "Không thể tải bản sửa." });
    }
}

async function handleDecision(
    req: Request,
    res: Response,
    action: "approve" | "reject",
): Promise<void> {
    const revisionId = parseProductId(req.params.revisionId);
    if (revisionId === null) {
        res.status(400).json({ message: "ID bản sửa không hợp lệ." });
        return;
    }

    const adminId = req.authUser?.id;
    if (!adminId) {
        res.status(401).json({ message: "Bạn cần đăng nhập." });
        return;
    }

    try {
        const version = parseSellerProductRevisionVersion(req.body?.version);
        const decision: RevisionDecision = action === "approve"
            ? { action }
            : { action, reason: readText(req.body?.reason, "reason", 1, 500) };

        res.json(await decideProductRevision(revisionId, version, BigInt(adminId), decision));
    } catch (error) {
        if (error instanceof ProductValidationError) {
            res.status(400).json({ field: error.field, message: error.message });
            return;
        }
        if (error instanceof SellerProductError) {
            res.status(error.status).json({ code: error.code, message: error.message });
            return;
        }
        console.error("Xử lý bản sửa thất bại:", error);
        res.status(500).json({ message: "Không thể xử lý bản sửa." });
    }
}

export const approveAdminProductRevision = (req: Request, res: Response) =>
    handleDecision(req, res, "approve");

export const rejectAdminProductRevision = (req: Request, res: Response) =>
    handleDecision(req, res, "reject");