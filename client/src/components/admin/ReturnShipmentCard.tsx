import type { SimulatedReturnShipment } from "../../types/simulatedShipping";
import { ShipmentCardLayout } from "./ShipmentCard";

type ReturnShipmentCardProps = {
    shipment: SimulatedReturnShipment;
    busy: boolean;
    disabled: boolean;
    onAction: (shipment: SimulatedReturnShipment) => void;
};

const directionLabels = {
    return_pickup: "Trả hàng về kho",
    return_to_shop: "Trả hàng về shop",
    return_to_buyer: "Gửi lại người mua",
};

export default function ReturnShipmentCard({ shipment, busy, disabled, onAction }: ReturnShipmentCardProps) {
    const { action, direction, dropOff } = shipment;
    const actionLabels = {
        pickup: "Đã lấy hàng từ người mua",
        receive: dropOff ? "Kho đã nhận trực tiếp" : "Kho đã nhận hàng",
        "forward/start": "Bắt đầu giao từ kho",
        "forward/deliver": direction === "return_to_shop" ? "Shop đã nhận hàng" : "Người mua đã nhận lại hàng",
    };
    const badge = action === "forward/deliver"
        ? direction === "return_to_shop" ? "Đang trả hàng về shop" : "Đang gửi lại người mua"
        : directionLabels[direction];

    return (
        <ShipmentCardLayout
            trackingCode={shipment.trackingCode}
            badge={badge}
            timestamp={shipment.pickedUpAt}
            timestampLabel="Nhận hàng lúc"
            originLabel={dropOff ? "Người mua tự mang đến kho" : "Lấy hàng"}
            origin={shipment.origin}
            destination={shipment.destination}
            orderLabel={`Đơn ${shipment.orderCode} · ${shipment.shopName}`}
        >
            <button
                type="button"
                className="simulated-shipping-card__action"
                disabled={disabled}
                aria-busy={busy}
                onClick={() => onAction(shipment)}
            >
                {busy ? "Đang xác nhận…" : actionLabels[action]}
            </button>
        </ShipmentCardLayout>
    );
}
