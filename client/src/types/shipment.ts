export type ShipmentStatus =
    | "created"
    | "picked_up"
    | "in_transit"
    | "delivered"
    | "failed"
    | "returned"
    | "cancelled";

export type HandoverMethod = "pickup" | "drop_off";

export type ShipmentSummary = {
    id: string;
    trackingCode: string;
    carrier: string;
    status: ShipmentStatus;
    handoverMethod: HandoverMethod;
    createdAt: string;
};

// Dữ liệu client gửi khi shop chuẩn bị hàng xong.
export type PrepareSellerOrderInput = {
    handoverMethod: HandoverMethod;
};

// Thông tin shipment API trả về sau khi chuẩn bị hàng.
export type PreparedShipment = ShipmentSummary & {
    orderId: string;
    pickupAddress: string | null;
    pickupContactName: string | null;
    pickupContactPhone: string | null;
};

export type PrepareSellerOrderResponse = {
    message: string;
    reused: boolean;
    shipment: PreparedShipment;
};