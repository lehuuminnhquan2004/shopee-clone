import type { ShippingShipment } from "../../types/simulatedShipping";
import "./ShipmentCard.css";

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
        <article className="simulated-shipping-card">
            <h2>{shipment.trackingCode}</h2>
            <dl>
                <dt>Mã đơn hàng</dt>
                <dd>{shipment.order.orderCode}</dd>

                <dt>Shop</dt>
                <dd>{shipment.order.shop.name}</dd>

                <dt>Trạng thái</dt>
                <dd>
                    {shipment.status === "picked_up"
                        ? "Đã nhận hàng từ shop"
                        : "Đang vận chuyển"}
                </dd>

                <dt>Thời gian nhận hàng</dt>
                <dd>
                    {shipment.pickedUpAt ? (
                        <time dateTime={shipment.pickedUpAt}>
                            {new Date(shipment.pickedUpAt).toLocaleString("vi-VN")}
                        </time>
                    ) : "Chưa có thông tin"}
                </dd>

                <dt>Người nhận</dt>
                <dd>{shipment.order.receiverName}</dd>

                <dt>Số điện thoại</dt>
                <dd>{shipment.order.receiverPhone}</dd>

                <dt>Địa chỉ giao hàng</dt>
                <dd>{shipment.order.shippingAddress}</dd>
            </dl>
            <div className="simulated-shipping-card__actions">
                <button
                    type="button"
                    className="simulated-shipping-card__deliver"
                    disabled={actionsDisabled}
                    onClick={() => onDeliver(shipment)}
                    aria-label={`Xác nhận giao thành công vận đơn ${shipment.trackingCode}`}
                >
                    Giao thành công
                </button>
            </div>
        </article>
    );
}
