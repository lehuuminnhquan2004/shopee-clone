import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth.js";
import { confirmSellerOrder, getMyShop, getSellerOrderReturn, getSellerOrders } from "../controllers/seller-shop.controller.js";
import { getSellerWallet, getSellerWalletSettlements } from "../controllers/seller-wallet.controller.js";
import { prepareSellerOrder } from "../controllers/seller-shipment.controller.js";
import { requireActiveOwnedShop } from "../middlewares/requireActiveOwnedShop.js";
import { productImageUploader, uploadProductImageError } from "../middlewares/uploadProductImage.js";
import { uploadProductImage } from "../controllers/seller-product-image.controller.js";
import { createSellerProductHandler, submitSellerProductForReview, updateSellerDraftHandler } from "../controllers/seller-product.controller.js";
import { deleteSellerDraft, getSellerDraft, getSellerDrafts } from "../controllers/seller-product-draft.controller.js";
import { validateConfirmReceivedOrderId } from "../middlewares/validateConfirmReceivedOrderId.js";
import { deleteSellerProduct, getSellerProduct, getSellerProducts, patchSellerModelCommerce, updateSellerProductVisibility } from "../controllers/seller-product-management.controller.js";

export const sellerRouter = Router();

// Mọi API bên trong router này đều yêu cầu đăng nhập.
sellerRouter.use(requireAuth);

sellerRouter.get("/shop", getMyShop);
sellerRouter.get("/wallet", getSellerWallet);
sellerRouter.get("/wallet/settlements", getSellerWalletSettlements);
sellerRouter.get("/orders", getSellerOrders);
sellerRouter.patch("/orders/:orderId/confirm",confirmSellerOrder);
sellerRouter.post("/orders/:orderId/shipment",prepareSellerOrder);
sellerRouter.get("/orders/:orderId/return-request",validateConfirmReceivedOrderId,getSellerOrderReturn);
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
sellerRouter.get("/products/drafts", requireActiveOwnedShop, getSellerDrafts);
sellerRouter.get("/products/drafts/:productId", requireActiveOwnedShop, getSellerDraft);
sellerRouter.put("/products/drafts/:productId", requireActiveOwnedShop, updateSellerDraftHandler);
sellerRouter.delete("/products/drafts/:productId", requireActiveOwnedShop, deleteSellerDraft);
sellerRouter.patch("/products/:productId/submit-review",
    requireActiveOwnedShop,
    submitSellerProductForReview,
);
sellerRouter.get("/products", getSellerProducts);
sellerRouter.get("/products/:productId", getSellerProduct);

sellerRouter.patch("/products/:productId/visibility",requireActiveOwnedShop,updateSellerProductVisibility);
sellerRouter.delete("/products/:productId",requireActiveOwnedShop,deleteSellerProduct);
sellerRouter.patch(
    "/products/:productId/models/:modelId/commerce",
    requireActiveOwnedShop,
    patchSellerModelCommerce,
);



