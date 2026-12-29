import { Router } from "express";
import {
    deleteSellerDraft,
    getSellerDraft,
    getSellerDrafts,
} from "../controllers/seller-product-draft.controller.js";
import { uploadProductImage } from "../controllers/seller-product-image.controller.js";
import {
    deleteSellerProduct,
    getSellerProduct,
    getSellerProducts,
    patchSellerModelCommerce,
    updateSellerModelVisibility,
    updateSellerProductVisibility,
} from "../controllers/seller-product-management.controller.js";
import {
    createSellerProductHandler,
    submitSellerProductForReview,
    updateSellerDraftHandler,
} from "../controllers/seller-product.controller.js";
import { requireActiveOwnedShop } from "../middlewares/requireActiveOwnedShop.js";
import {
    productImageUploader,
    uploadProductImageError,
} from "../middlewares/uploadProductImage.js";

export const sellerProductRouter = Router();

sellerProductRouter.get("/", getSellerProducts);
sellerProductRouter.post("/", requireActiveOwnedShop, createSellerProductHandler);
sellerProductRouter.post(
    "/images",
    requireActiveOwnedShop,
    productImageUploader.single("image"),
    uploadProductImage,
    uploadProductImageError,
);

sellerProductRouter.get("/drafts", requireActiveOwnedShop, getSellerDrafts);
sellerProductRouter.get("/drafts/:productId", requireActiveOwnedShop, getSellerDraft);
sellerProductRouter.put("/drafts/:productId", requireActiveOwnedShop, updateSellerDraftHandler);
sellerProductRouter.delete("/drafts/:productId", requireActiveOwnedShop, deleteSellerDraft);

sellerProductRouter.get("/:productId", getSellerProduct);
sellerProductRouter.patch("/:productId/submit-review",requireActiveOwnedShop,submitSellerProductForReview);
sellerProductRouter.patch("/:productId/visibility",requireActiveOwnedShop,updateSellerProductVisibility);
sellerProductRouter.delete("/:productId", requireActiveOwnedShop, deleteSellerProduct);
sellerProductRouter.patch("/:productId/models/:modelId/commerce",requireActiveOwnedShop,patchSellerModelCommerce);
sellerProductRouter.patch(
    "/:productId/models/:modelId/visibility",
    requireActiveOwnedShop,
    updateSellerModelVisibility,
);
