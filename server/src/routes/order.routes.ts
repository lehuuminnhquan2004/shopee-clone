import { Router } from "express";
import { cancelBuyerOrderHandler, confirmReceivedOrder, getBuyerOrders } from "../controllers/order.controller.js";
import { requireAuth } from "../middlewares/requireAuth.js";
import {
    validateConfirmReceivedOrderId,
} from "../middlewares/validateConfirmReceivedOrderId.js";
import { createBuyerReturnRequest, getBuyerReturnRequest } from "../controllers/order-return.controller.js";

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

orderRouter.post("/:orderId/return-request",
    validateConfirmReceivedOrderId,
    createBuyerReturnRequest,
);

orderRouter.get(
    "/:orderId/return-request",
    validateConfirmReceivedOrderId,
    getBuyerReturnRequest,
);