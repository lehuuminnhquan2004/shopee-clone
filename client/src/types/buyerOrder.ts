import type { OrderReturnStatus } from "./orderReturn";
import type { HandoverMethod, ShipmentStatus } from "./shipment";

export type BuyerOrderStatus =
    | "pending_payment"
    | "pending_confirm"
    | "to_ship"
    | "shipping"
    | "delivered"
    | "completed"
    | "cancelled"
    | "return_refund";

export type BuyerOrder = {
    id: string;
    orderCode: string;
    status: BuyerOrderStatus;
    shopName: string;
    totalAmount: string;
    createdAt: string;
    deliveredAt: string | null;
    completedAt: string | null;
    items: {
        id: string;
        productName: string;
        modelName: string | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: string;
        modelId: string | null;
        isReviewed: boolean;
        canReview: boolean;
    }[];
    canCancel: boolean;
    canRequestReturn: boolean;
    orderReturn: BuyerOrderReturn | null;
};

export type BuyerOrdersResponse = {
    orders: BuyerOrder[];
    pagination: {
        page: number;
        limit: number;
        hasNextPage: boolean;
    };
};

export type BuyerOrderItem = BuyerOrder["items"][number];

export type BuyerOrderReturn = {
    status: OrderReturnStatus;
    reason: string;
    rejectReason: string | null;
    inspectedAt: string | null;
    handoverMethod: HandoverMethod | null;
    handoverDueAt: string | null;
    receivedAt: string | null;
    refund: { amount: string; createdAt: string } | null;
    shipments: {
        direction: "return_pickup" | "return_to_buyer";
        status: ShipmentStatus;
        trackingCode: string;
    }[];
};

export type BuyerReturnRequestDetail = Omit<BuyerOrderReturn, "shipments"> & {
    orderCode: string;
    warehouseAddress: string | null;
    requestedAt: string;
    decidedAt: string | null;
    handedOverAt: string | null;
    cancelledAt: string | null;
    shipments: (BuyerOrderReturn["shipments"][number] & {
        pickedUpAt: string | null;
        deliveredAt: string | null;
    })[];
};

