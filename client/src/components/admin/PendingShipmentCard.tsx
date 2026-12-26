import type { PendingShipment } from "../../types/simulatedShipping";
import ShipmentCard from "./ShipmentCard";

type PendingShipmentCardProps = {
    shipment: PendingShipment;
    receiving: boolean;
    actionsDisabled: boolean;
    onPickup: (shipmentId: string) => void;
};

export default function PendingShipmentCard({
    shipment,
    receiving,
    actionsDisabled,
    onPickup,
}: PendingShipmentCardProps) {
    return (
        <ShipmentCard shipment={shipment} timestamp={shipment.createdAt} timestampLabel="Chuẩn bị lúc">
            <button
                type="button"
                className="simulated-shipping-card__action"
                disabled={actionsDisabled || receiving}
                aria-busy={receiving}
                onClick={() => onPickup(shipment.id)}
                aria-label={`Xác nhận đã nhận hàng cho vận đơn ${shipment.trackingCode}`}
            >
                {receiving ? "Đang xác nhận..." : "Đã nhận hàng"}
            </button>
        </ShipmentCard>
    );
}
