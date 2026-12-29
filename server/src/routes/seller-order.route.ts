import { Router } from "express";
import { prepareSellerOrder } from "../controllers/seller-shipment.controller.js";
import {
    confirmSellerOrder,
    getSellerOrderReturn,
    getSellerOrders,
} from "../controllers/seller-shop.controller.js";
import { validateConfirmReceivedOrderId } from "../middlewares/validateConfirmReceivedOrderId.js";

export const sellerOrderRouter = Router();

sellerOrderRouter.get("/", getSellerOrders);
sellerOrderRouter.patch("/:orderId/confirm", confirmSellerOrder);
sellerOrderRouter.post("/:orderId/shipment", prepareSellerOrder);
sellerOrderRouter.get(
    "/:orderId/return-request",
    validateConfirmReceivedOrderId,
    getSellerOrderReturn,
);
