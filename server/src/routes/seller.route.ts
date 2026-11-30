import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth.js";
import { getMyShop, getSellerOrders } from "../controllers/seller-shop.controller.js";

export const sellerRouter = Router();

// Mọi API bên trong router này đều yêu cầu đăng nhập.
sellerRouter.use(requireAuth);

sellerRouter.get("/shop", getMyShop);
sellerRouter.get("/orders", getSellerOrders);