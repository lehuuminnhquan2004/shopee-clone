import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth.js";
import { confirmSellerOrder, getMyShop, getSellerOrders } from "../controllers/seller-shop.controller.js";
import { prepareSellerOrder } from "../controllers/seller-shipment.controller.js";
import { requireActiveOwnedShop } from "../middlewares/requireActiveOwnedShop.js";
import { productImageUploader, uploadProductImageError } from "../middlewares/uploadProductImage.js";
import { uploadProductImage } from "../controllers/seller-product-image.controller.js";
import { createSellerProductHandler } from "../controllers/seller-product.controller.js";

export const sellerRouter = Router();

// Mọi API bên trong router này đều yêu cầu đăng nhập.
sellerRouter.use(requireAuth);

sellerRouter.get("/shop", getMyShop);
sellerRouter.get("/orders", getSellerOrders);
sellerRouter.patch("/orders/:orderId/confirm",confirmSellerOrder);
sellerRouter.post("/orders/:orderId/shipment",prepareSellerOrder);
sellerRouter.post("/products/images",
    requireActiveOwnedShop,
    productImageUploader.single("image"),
    uploadProductImage,
    uploadProductImageError,
);
sellerRouter.post("/products",
    requireActiveOwnedShop,
    createSellerProductHandler,
);