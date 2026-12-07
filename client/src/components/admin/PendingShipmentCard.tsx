import type { PendingShipment } from "../../types/simulatedShipping";
import "./ShipmentCard.css";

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
        <article className="simulated-shipping-card">
            <h2>{shipment.trackingCode}</h2>
            <dl>
                <dt>Mã đơn hàng</dt>
                <dd>{shipment.order.orderCode}</dd>

                <dt>Shop</dt>
                <dd>{shipment.order.shop.name}</dd>

                <dt>Cách bàn giao</dt>
                <dd>
                    {shipment.handoverMethod === "pickup"
                        ? "Đến lấy tại shop"
                        : "Shop gửi tại bưu cục"}
                </dd>

                <dt>Thời gian chuẩn bị xong</dt>
                <dd>
                    <time dateTime={shipment.createdAt}>
                        {new Date(shipment.createdAt).toLocaleString("vi-VN")}
                    </time>
                </dd>

                {shipment.handoverMethod === "pickup" && (
                    <>
                        <dt>Người bàn giao</dt>
                        <dd>{shipment.pickupContactName ?? "Chưa có thông tin"}</dd>

                        <dt>Số điện thoại</dt>
                        <dd>{shipment.pickupContactPhone ?? "Chưa có thông tin"}</dd>

                        <dt>Địa chỉ lấy hàng</dt>
                        <dd>{shipment.pickupAddress ?? "Chưa có thông tin"}</dd>
                    </>
                )}
            </dl>
            <div className="simulated-shipping-card__actions">
                <button
                    type="button"
                    className="simulated-shipping-card__pickup"
                    disabled={actionsDisabled || receiving}
                    onClick={() => onPickup(shipment.id)}
                    aria-label={`Xác nhận đã nhận hàng cho vận đơn ${shipment.trackingCode}`}
                >
                    {receiving ? "Đang xác nhận..." : "Đã nhận hàng"}
                </button>
            </div>
        </article>
    );
}
