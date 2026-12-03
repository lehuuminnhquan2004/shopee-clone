import type { ShipmentSummary } from "./shipment";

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