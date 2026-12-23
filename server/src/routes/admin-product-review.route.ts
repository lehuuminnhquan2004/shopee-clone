import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth.js";
import { requireAdmin } from "../middlewares/requireAdmin.js";
import {
    approveProduct,
    getPendingProducts,
    rejectProduct,
} from "../controllers/admin-product-review.controller.js";

export const adminProductReviewRouter = Router();

adminProductReviewRouter.use(requireAuth, requireAdmin);

adminProductReviewRouter.get("/pending", getPendingProducts);
adminProductReviewRouter.patch("/:productId/approve", approveProduct);
adminProductReviewRouter.patch("/:productId/reject", rejectProduct);
