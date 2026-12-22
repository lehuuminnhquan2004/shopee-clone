import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth.js";

import { createOrderItemReview } from "../controllers/product-review.controller.js";
import { validateReviewOrderItemId } from "../middlewares/validateReviewOrderItemId.js";

export const productReviewRouter = Router();

productReviewRouter.post(
    "/items/:orderItemId/review",
    requireAuth,
    validateReviewOrderItemId,
    createOrderItemReview,
);