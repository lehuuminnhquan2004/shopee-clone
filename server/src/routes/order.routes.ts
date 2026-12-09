import { Router } from "express";
import { confirmReceivedOrder } from "../controllers/order.controller.js";
import { requireAuth } from "../middlewares/requireAuth.js";
import {
    validateConfirmReceivedOrderId,
} from "../middlewares/validateConfirmReceivedOrderId.js";

const orderRouter = Router();

orderRouter.patch(
    "/:orderId/confirm-received",
    requireAuth,
    validateConfirmReceivedOrderId,
    confirmReceivedOrder,
);

export default orderRouter;