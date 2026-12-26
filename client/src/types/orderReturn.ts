import type { BuyerOrderStatus } from "./buyerOrder";
import type { ShipmentStatus } from "./shipment";

export type AdminReturnQueue =
    | "requested"
    | "awaiting_return"
    | "in_transit"
    | "received"
    | "forward"
    | "all";

export type OrderReturnStatus =
    | "requested" | "awaiting_return" | "in_transit" | "received"
    | "refunded" | "rejected" | "cancelled";

export type ShipmentDirection =
    | "delivery" | "return_pickup" | "return_to_shop" | "return_to_buyer";

export type AdminReturnItem = {
    id: string;
    productName: string;
    modelName: string | null;
    quantity: number;
};

export type AdminReturnShipment = {
    id: string;
    direction: ShipmentDirection;
    status: ShipmentStatus;
    trackingCode: string;
    pickupAddress: string | null;
    pickupContactName: string | null;
    pickupContactPhone: string | null;
    pickedUpAt: string | null;
    deliveredAt: string | null;
};

export type AdminOrderReturn = {
    id: string;
    status: OrderReturnStatus;
    reason: string;
    rejectReason: string | null;
    handoverMethod: "pickup" | "drop_off" | null;
    requestedAt: string;
    handoverDueAt: string | null;
    handedOverAt: string | null;
    receivedAt: string | null;
    inspectedAt: string | null;
    cancelledAt: string | null;
    order: {
        id: string;
        orderCode: string;
        totalAmount: string;
        items: AdminReturnItem[];
        status: BuyerOrderStatus;
        shop: { name: string };
    };
    shipments: AdminReturnShipment[];
    forwardRecipient: { address: string; name: string; phone: string } | null;
    refund: { id: string; amount: string; createdAt: string } | null;
};

export type AdminOrderReturnsResponse = {
    returns: AdminOrderReturn[];
    pagination: { page: number; hasNextPage: boolean };
};
