import { Router } from "express";
import { cancelBuyerOrderHandler, confirmReceivedOrder, getBuyerOrders } from "../controllers/order.controller.js";
import { requireAuth } from "../middlewares/requireAuth.js";
import {
    validateConfirmReceivedOrderId,
} from "../middlewares/validateConfirmReceivedOrderId.js";

export const orderRouter = Router();
orderRouter.use(requireAuth)

orderRouter.patch("/:orderId/confirm-received",
    validateConfirmReceivedOrderId,
    confirmReceivedOrder,
);
orderRouter.get("/", getBuyerOrders);

orderRouter.patch("/:orderId/cancel",
    validateConfirmReceivedOrderId,
    cancelBuyerOrderHandler,
);