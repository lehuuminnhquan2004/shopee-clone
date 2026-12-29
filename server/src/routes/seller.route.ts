import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth.js";
import { getMyShop } from "../controllers/seller-shop.controller.js";
import { getSellerWallet, getSellerWalletSettlements } from "../controllers/seller-wallet.controller.js";
import { sellerOrderRouter } from "./seller-order.route.js";
import { sellerProductRouter } from "./seller-product.route.js";

export const sellerRouter = Router();

// Mọi API bên trong router này đều yêu cầu đăng nhập.
sellerRouter.use(requireAuth);

sellerRouter.get("/shop", getMyShop);
sellerRouter.get("/wallet", getSellerWallet);
sellerRouter.get("/wallet/settlements", getSellerWalletSettlements);
sellerRouter.use("/orders", sellerOrderRouter);
sellerRouter.use("/products", sellerProductRouter);
