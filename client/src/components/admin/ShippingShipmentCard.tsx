import type { ShippingShipment } from "../../types/simulatedShipping";
import ShipmentCard from "./ShipmentCard";

type ShippingShipmentCardProps = {
    shipment: ShippingShipment;
    actionsDisabled: boolean;
    onDeliver: (shipment: ShippingShipment) => void;
};

export default function ShippingShipmentCard({
    shipment,
    actionsDisabled,
    onDeliver,
}: ShippingShipmentCardProps) {
    return (
        <ShipmentCard
            shipment={shipment}
            timestamp={shipment.pickedUpAt}
            timestampLabel="Nhận hàng lúc"
            statusLabel={shipment.status === "picked_up" ? "Đã nhận hàng từ shop" : "Đang vận chuyển"}
        >
            <button
                type="button"
                className="simulated-shipping-card__action"
                disabled={actionsDisabled}
                onClick={() => onDeliver(shipment)}
                aria-label={`Xác nhận giao thành công vận đơn ${shipment.trackingCode}`}
            >
                Giao thành công
            </button>
        </ShipmentCard>
    );
}
