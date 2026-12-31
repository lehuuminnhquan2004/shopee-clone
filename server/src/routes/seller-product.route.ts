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
    getSellerProductRevision,
    getSellerProducts,
    patchSellerModelCommerce,
    submitSellerProductRevision,
    updateSellerModelVisibility,
    updateSellerProductVisibility,
    withdrawSellerProductRevisionHandler,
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

//Chỉnh sửa ko cần chờ duyệt
sellerProductRouter.patch("/:productId/submit-review", requireActiveOwnedShop, submitSellerProductForReview);
sellerProductRouter.patch("/:productId/visibility", requireActiveOwnedShop, updateSellerProductVisibility);
sellerProductRouter.delete("/:productId", requireActiveOwnedShop, deleteSellerProduct);
sellerProductRouter.patch("/:productId/models/:modelId/commerce", requireActiveOwnedShop, patchSellerModelCommerce);
sellerProductRouter.patch(
    "/:productId/models/:modelId/visibility",
    requireActiveOwnedShop,
    updateSellerModelVisibility,
);

//Chỉnh sửa cần chờ duyet
sellerProductRouter.get("/:productId/revision", requireActiveOwnedShop, getSellerProductRevision,);
sellerProductRouter.put("/:productId/revision", requireActiveOwnedShop, submitSellerProductRevision);
sellerProductRouter.patch("/:productId/revisions/:revisionId/withdraw", requireActiveOwnedShop, withdrawSellerProductRevisionHandler);
