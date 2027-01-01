import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth.js";
import { requireAdmin } from "../middlewares/requireAdmin.js";
import {
    approveProduct,
    getPendingProducts,
    rejectProduct,
} from "../controllers/admin-product-review.controller.js";
import { approveAdminProductRevision, getRevisionDetailHandler, listPendingRevisionsHandler, rejectAdminProductRevision } from "../controllers/admin-product-revision.controller.js";

export const adminProductReviewRouter = Router();

adminProductReviewRouter.use(requireAuth, requireAdmin);

//Duyệt bản nháp 
adminProductReviewRouter.get("/pending", getPendingProducts);
adminProductReviewRouter.patch("/:productId/approve", approveProduct);
adminProductReviewRouter.patch("/:productId/reject", rejectProduct);

//Xem bản yêu cầu cập nhập sản phẩm
adminProductReviewRouter.get("/revisions/pending", listPendingRevisionsHandler);
adminProductReviewRouter.get("/revisions/:revisionId", getRevisionDetailHandler);
adminProductReviewRouter.patch("/revisions/:revisionId/approve", approveAdminProductRevision);
adminProductReviewRouter.patch("/revisions/:revisionId/reject", rejectAdminProductRevision);
