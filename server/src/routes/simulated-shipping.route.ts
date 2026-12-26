import { deliverReturnFromWarehouse, getSimulatedReturnShipments, pickupReturnShipment, receiveReturnShipment, startReturnFromWarehouse } from "../controllers/order-return.controller.js";
import { validateConfirmReceivedOrderId } from "../middlewares/validateConfirmReceivedOrderId.js";
import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth.js";
import { requireAdmin } from "../middlewares/requireAdmin.js";
import { deliverSimulatedShipment, getPendingShipments, getShippingShipments, pickupSimulatedShipment } from "../controllers/simulated-shipping.controller.js";
import { deliveryProofUploader, uploadDeliveryProofError } from "../middlewares/uploadDeliveryProof.js";
import { validateDeliveryShipmentId } from "../middlewares/validateDeliveryShipmentId.js";

export const simulatedShippingRouter = Router();

simulatedShippingRouter.use(requireAuth, requireAdmin);

simulatedShippingRouter.get("/shipments", getPendingShipments);
simulatedShippingRouter.get("/shipments/shipping",getShippingShipments);

simulatedShippingRouter.patch("/shipments/:shipmentId/pickup",pickupSimulatedShipment);
simulatedShippingRouter.patch("/shipments/:shipmentId/deliver",
    validateDeliveryShipmentId,
    deliveryProofUploader.single("proofImage"),
    deliverSimulatedShipment,
    uploadDeliveryProofError,
);


simulatedShippingRouter.get("/return-shipments", getSimulatedReturnShipments);
simulatedShippingRouter.patch("/orders/:orderId/return/pickup", validateConfirmReceivedOrderId, pickupReturnShipment);
simulatedShippingRouter.patch("/orders/:orderId/return/receive", validateConfirmReceivedOrderId, receiveReturnShipment);
simulatedShippingRouter.patch("/orders/:orderId/return/forward/start", validateConfirmReceivedOrderId, startReturnFromWarehouse);
simulatedShippingRouter.patch("/orders/:orderId/return/forward/deliver", validateConfirmReceivedOrderId, deliverReturnFromWarehouse);
