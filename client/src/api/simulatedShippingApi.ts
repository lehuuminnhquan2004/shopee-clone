import { api } from "../lib/api";
import type {
    GetPendingShipmentsResponse,
    PendingShipmentsQuery,
    PickupShipmentResponse,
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