import type { HandoverMethod, ShipmentSummary } from "./shipment";

export type PendingShipmentsQuery = {
    page?: number;
    limit?: number;
};

export type PendingShipment = ShipmentSummary & {
    pickupAddress: string | null;
    pickupContactName: string | null;
    pickupContactPhone: string | null;
    order: {
        id: string;
        orderCode: string;
        status: "to_ship";
        receiverName: string;
        receiverPhone: string;
        shippingAddress: string;
        shop: {
            id: string;
            name: string;
        };
    };
};

export type GetPendingShipmentsResponse = {
    shipments: PendingShipment[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
};

export type PickupShipmentResponse = {
    message: string;
    reused: boolean;
    shipment: {
        id: string;
        trackingCode: string;
        status: "picked_up";
        pickedUpAt: string | null;
    };
    order: {
        id: string;
        orderCode: string;
        status: "shipping";
        shippedAt: string | null;
    };
};

export type ShippingShipmentsQuery = {
    page?: number;
    limit?: number;
};

export type ShippingShipment = {
    id: string;
    trackingCode: string;
    carrier: string;
    status: "picked_up" | "in_transit";
    handoverMethod: HandoverMethod;
    pickupAddress: string | null;
    pickupContactName: string | null;
    pickupContactPhone: string | null;
    pickedUpAt: string | null;
    order: {
        id: string;
        orderCode: string;
        status: "shipping";
        receiverName: string;
        receiverPhone: string;
        shippingAddress: string;
        shop: {
            id: string;
            name: string;
        };
    };
};

export type GetShippingShipmentsResponse = {
    shipments: ShippingShipment[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
};

export type DeliverShipmentResponse = {
    message: string;
    reused: boolean;
    shipment: {
        id: string;
        trackingCode: string;
        status: "delivered";
        deliveredAt: string | null;

        // Khóa file riêng trên server, chưa phải URL hiển thị ảnh.
        proofImageUrl: string | null;
    };
    order: {
        id: string;
        orderCode: string;
        status: "delivered" | "completed";
        deliveredAt: string | null;
    };
};
