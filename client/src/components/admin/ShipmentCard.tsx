import { useState, type ReactNode } from "react";
import type { PendingShipment, ShippingShipment } from "../../types/simulatedShipping";
import "./ShipmentCard.css";

type ShipmentCardProps = {
    shipment: PendingShipment | ShippingShipment;
    timestamp: string | null;
    timestampLabel: string;
    statusLabel?: string;
    children: ReactNode;
};

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
});

export default function ShipmentCard({
    shipment,
    timestamp,
    timestampLabel,
    statusLabel,
    children,
}: ShipmentCardProps) {
    const [copyMessage, setCopyMessage] = useState("");
    const { trackingCode, order } = shipment;
    const isPickup = shipment.handoverMethod === "pickup";

    async function handleCopy() {
        try {
            await navigator.clipboard.writeText(trackingCode);
            setCopyMessage("Đã sao chép mã vận đơn.");
        } catch {
            setCopyMessage("Không sao chép được. Bạn có thể chọn và sao chép mã vận đơn.");
        }
    }

    return (
        <article className="simulated-shipping-card">
            <header className="simulated-shipping-card__header">
                <div className="simulated-shipping-card__identity">
                    <h2>{trackingCode}</h2>
                    <button
                        type="button"
                        className="simulated-shipping-card__copy"
                        aria-label={`Sao chép mã vận đơn ${trackingCode}`}
                        onClick={handleCopy}
                    >
                        Sao chép
                    </button>
                    <span className="simulated-shipping-card__badge">Giao đi</span>
                </div>
                {timestamp && (
                    <time dateTime={timestamp}>
                        {timestampLabel} {dateFormatter.format(new Date(timestamp))}
                    </time>
                )}
                <span className="simulated-shipping-card__copy-message" role="status">{copyMessage}</span>
            </header>

            <div className="simulated-shipping-card__route">
                <dl>
                    <dt>{isPickup ? "Lấy hàng" : "Bàn giao tại bưu cục"}</dt>
                    <dd>
                        <strong>
                            {(isPickup && shipment.pickupContactName) || order.shop.name}
                            {isPickup && shipment.pickupContactPhone && ` · ${shipment.pickupContactPhone}`}
                        </strong>
                        {isPickup && <span>{shipment.pickupAddress ?? "Chưa có địa chỉ lấy hàng"}</span>}
                    </dd>
                </dl>
                <span className="simulated-shipping-card__arrow" aria-hidden="true">→</span>
                <dl>
                    <dt>Giao đến</dt>
                    <dd>
                        <strong>{order.receiverName} · {order.receiverPhone}</strong>
                        <span>{order.shippingAddress}</span>
                    </dd>
                </dl>
            </div>

            <footer className="simulated-shipping-card__footer">
                <p>
                    Đơn {order.orderCode} · {order.shop.name} · {isPickup ? "Đến lấy tại shop" : "Shop gửi tại bưu cục"}
                    {statusLabel && ` · ${statusLabel}`}
                </p>
                {children}
            </footer>
        </article>
    );
}
