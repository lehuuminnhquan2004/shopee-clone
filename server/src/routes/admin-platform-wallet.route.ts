import { Router } from "express";
import { getPlatformRevenue, getPlatformRevenueHistory } from "../controllers/admin-platform-wallet.controller.js";
import { requireAdmin } from "../middlewares/requireAdmin.js";
import { requireAuth } from "../middlewares/requireAuth.js";

export const adminPlatformWalletRouter = Router();

adminPlatformWalletRouter.use(requireAuth, requireAdmin);
adminPlatformWalletRouter.get("/", getPlatformRevenue);
adminPlatformWalletRouter.get("/settlements", getPlatformRevenueHistory);
