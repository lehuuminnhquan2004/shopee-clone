import { api } from "../lib/api";
import type {
    DeliverShipmentResponse,
    GetPendingShipmentsResponse,
    GetShippingShipmentsResponse,
    PendingShipmentsQuery,
    PickupShipmentResponse,
    ShippingShipmentsQuery,
} from "../types/simulatedShipping";

export async function getPendingShipments(
    query: PendingShipmentsQuery = {},
    signal?: AbortSignal,
): Promise<GetPendingShipmentsResponse> {
    const { data } = await api.get<GetPendingShipmentsResponse>(
        "/api/simulated-shipping/shipments",
        {
            params: query,
            signal,
            timeout: 10000,
        },
    );

    return data;
}

export async function pickupSimulatedShipment(
    shipmentId: string,
): Promise<PickupShipmentResponse> {
    const { data } = await api.patch<PickupShipmentResponse>(
        `/api/simulated-shipping/shipments/${encodeURIComponent(shipmentId)}/pickup`,
        undefined,
        {
            timeout: 20000,
        },
    );

    return data;
}

export async function getShippingShipments(
    query: ShippingShipmentsQuery = {},
    signal?: AbortSignal,
): Promise<GetShippingShipmentsResponse> {
    const { data } = await api.get<GetShippingShipmentsResponse>(
        "/api/simulated-shipping/shipments/shipping",
        {
            params: query,
            signal,
            timeout: 10000,
        },
    );

    return data;
}

export async function deliverSimulatedShipment(
    shipmentId: string,
    proofImage: File,
): Promise<DeliverShipmentResponse> {
    const formData = new FormData();

    formData.append("proofImage", proofImage);

    const { data } = await api.patch<DeliverShipmentResponse>(
        `/api/simulated-shipping/shipments/${encodeURIComponent(shipmentId)}/deliver`,
        formData,
        {
            timeout: 60000,
        },
    );

    return data;
}