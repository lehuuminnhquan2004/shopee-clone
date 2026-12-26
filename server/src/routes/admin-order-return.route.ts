import { Router } from "express";
import { requireAdmin } from "../middlewares/requireAdmin.js";
import { requireAuth } from "../middlewares/requireAuth.js";
import { validateConfirmReceivedOrderId } from "../middlewares/validateConfirmReceivedOrderId.js";
import { approveReturnRequest, deliverReturnFromWarehouse, getAdminOrderReturns, inspectReturnAtWarehouse, pickupReturnFromWarehouse, pickupReturnShipment, prepareReturnFromWarehouse, receiveReturnShipment, rejectReturnRequest } from "../controllers/order-return.controller.js";

export const adminOrderReturnRouter = Router();

adminOrderReturnRouter.use(requireAuth, requireAdmin);

adminOrderReturnRouter.patch(
    "/orders/:orderId/return-request/approve",
    validateConfirmReceivedOrderId,
    approveReturnRequest,
);

adminOrderReturnRouter.patch(
    "/orders/:orderId/return-request/reject",
    validateConfirmReceivedOrderId,
    rejectReturnRequest,
);

adminOrderReturnRouter.patch(
    "/orders/:orderId/return-request/pickup",
    validateConfirmReceivedOrderId,
    pickupReturnShipment,
);

adminOrderReturnRouter.patch(
    "/orders/:orderId/return-request/receive",
    validateConfirmReceivedOrderId,
    receiveReturnShipment,
);

adminOrderReturnRouter.patch(
    "/orders/:orderId/return-request/inspect",
    validateConfirmReceivedOrderId,
    inspectReturnAtWarehouse,
);

adminOrderReturnRouter.patch(
    "/orders/:orderId/return-request/forward/prepare",
    validateConfirmReceivedOrderId,
    prepareReturnFromWarehouse,
);

adminOrderReturnRouter.patch(
    "/orders/:orderId/return-request/forward/pickup",
    validateConfirmReceivedOrderId,
    pickupReturnFromWarehouse,
);

adminOrderReturnRouter.patch(
    "/orders/:orderId/return-request/forward/deliver",
    validateConfirmReceivedOrderId,
    deliverReturnFromWarehouse,
);

adminOrderReturnRouter.get("/order-returns", getAdminOrderReturns)