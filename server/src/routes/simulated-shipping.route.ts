import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth.js";
import { requireAdmin } from "../middlewares/requireAdmin.js";
import { getPendingShipments, pickupSimulatedShipment } from "../controllers/simulated-shipping.controller.js";

export const simulatedShippingRouter = Router();

simulatedShippingRouter.use(requireAuth, requireAdmin);

simulatedShippingRouter.get("/shipments", getPendingShipments);
simulatedShippingRouter.patch("/shipments/:shipmentId/pickup",pickupSimulatedShipment);