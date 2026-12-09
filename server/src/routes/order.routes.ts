import { Router } from "express";
import { confirmReceivedOrder, getBuyerOrders } from "../controllers/order.controller.js";
import { requireAuth } from "../middlewares/requireAuth.js";
import {
    validateConfirmReceivedOrderId,
} from "../middlewares/validateConfirmReceivedOrderId.js";

export const orderRouter = Router();

orderRouter.patch("/:orderId/confirm-received",
    requireAuth,
    validateConfirmReceivedOrderId,
    confirmReceivedOrder,
);
orderRouter.get("/", requireAuth, getBuyerOrders);