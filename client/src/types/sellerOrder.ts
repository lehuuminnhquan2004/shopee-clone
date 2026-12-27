import type { OrderStatus, PaymentMethod } from "./checkout";
import type { OrderReturnStatus } from "./orderReturn";
import type { HandoverMethod, ShipmentStatus, ShipmentSummary } from "./shipment";

export type PreparationFilter = "unprocessed" | "processed";

//1 Dòng item trong order
export type SellerOrderItem = {
    id: string;
    productName: string;
    modelName: string | null;
    sku: string | null;
    imageUrl: string | null;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
};

//1 Order của shop
export type SellerOrder = {
    id: string;
    orderCode: string;
    status: OrderStatus;
    receiverName: string;
    totalAmount: string;
    createdAt: string;
    paymentMethod: PaymentMethod;
    items: SellerOrderItem[];
    shipment: ShipmentSummary | null;
    hasReturnRequest: boolean;
};
export type SellerOrdersQuery = {
    page?: number;
    limit?: number;
    status?: OrderStatus;
    preparation?: PreparationFilter;
};

export type GetSellerOrdersResponse = {
    orders: SellerOrder[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
};

export type ConfirmSellerOrderResponse = {
    message: string;
    alreadyConfirmed: boolean;
    order: {
        id: string;
        orderCode: string;
        status: "to_ship";
        confirmedAt: string | null;
    };
};

export type SellerOrderReturnDetail = {
    orderCode: string;
    orderStatus: OrderStatus;
    request: {
        status: OrderReturnStatus;
        reason: string;
        rejectReason: string | null;
        handoverMethod: HandoverMethod | null;
        requestedAt: string;
        decidedAt: string | null;
        handoverDueAt: string | null;
        handedOverAt: string | null;
        receivedAt: string | null;
        inspectedAt: string | null;
        cancelledAt: string | null;
    };
    returnToShopShipment: {
        status: ShipmentStatus;
        trackingCode: string;
        pickedUpAt: string | null;
        deliveredAt: string | null;
    } | null;
    refund: { amount: string; createdAt: string } | null;
    settlement: { netAmount: string; settledAt: string } | null;
};