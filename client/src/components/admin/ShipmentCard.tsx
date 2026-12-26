import { useState, type ReactNode } from "react";
import type { PendingShipment, ShipmentContact, ShippingShipment } from "../../types/simulatedShipping";
import "./ShipmentCard.css";

type ShipmentCardLayoutProps = {
    trackingCode: string | null;
    badge: string;
    timestamp: string | null;
    timestampLabel: string;
    originLabel: string;
    origin: ShipmentContact | null;
    destination: ShipmentContact | null;
    orderLabel: string;
    children: ReactNode;
};

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
});

export function ShipmentCardLayout({
    trackingCode,
    badge,
    timestamp,
    timestampLabel,
    originLabel,
    origin,
    destination,
    orderLabel,
    children,
}: ShipmentCardLayoutProps) {
    const [copyMessage, setCopyMessage] = useState("");

    async function handleCopy() {
        if (!trackingCode) return;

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
                    <h2>{trackingCode ?? "Chưa có mã vận đơn"}</h2>
                    {trackingCode && (
                        <button
                            type="button"
                            className="simulated-shipping-card__copy"
                            aria-label={`Sao chép mã vận đơn ${trackingCode}`}
                            onClick={handleCopy}
                        >
                            Sao chép
                        </button>
                    )}
                    <span className="simulated-shipping-card__badge">{badge}</span>
                </div>
                {timestamp && (
                    <time dateTime={timestamp}>
                        {timestampLabel} {dateFormatter.format(new Date(timestamp))}
                    </time>
                )}
                <span className="simulated-shipping-card__copy-message" role="status">{copyMessage}</span>
            </header>

            <div className="simulated-shipping-card__route">
                <ShipmentStop label={originLabel} contact={origin} />
                <span className="simulated-shipping-card__arrow" aria-hidden="true">→</span>
                <ShipmentStop label="Giao đến" contact={destination} />
            </div>

            <footer className="simulated-shipping-card__footer">
                <p>{orderLabel}</p>
                {children}
            </footer>
        </article>
    );
}

function ShipmentStop({ label, contact }: { label: string; contact: ShipmentContact | null }) {
    return (
        <dl>
            <dt>{label}</dt>
            <dd>
                {contact ? (
                    <>
                        <strong>{[contact.name, contact.phone].filter(Boolean).join(" · ")}</strong>
                        <span>{contact.address}</span>
                    </>
                ) : "Chưa có thông tin"}
            </dd>
        </dl>
    );
}

type ShipmentCardProps = {
    shipment: PendingShipment | ShippingShipment;
    timestamp: string | null;
    timestampLabel: string;
    statusLabel?: string;
    children: ReactNode;
};

export default function ShipmentCard({
    shipment, timestamp, timestampLabel, statusLabel, children,
}: ShipmentCardProps) {
    const { order } = shipment;
    const isPickup = shipment.handoverMethod === "pickup";
    const methodLabel = isPickup ? "Đến lấy tại shop" : "Shop gửi tại bưu cục";

    return (
        <ShipmentCardLayout
            trackingCode={shipment.trackingCode}
            badge="Giao đi"
            timestamp={timestamp}
            timestampLabel={timestampLabel}
            originLabel={isPickup ? "Lấy hàng" : "Bàn giao tại bưu cục"}
            origin={{
                name: (isPickup && shipment.pickupContactName) || order.shop.name,
                phone: isPickup ? shipment.pickupContactPhone : null,
                address: isPickup ? shipment.pickupAddress ?? "Chưa có địa chỉ lấy hàng" : "",
            }}
            destination={{ name: order.receiverName, phone: order.receiverPhone, address: order.shippingAddress }}
            orderLabel={[`Đơn ${order.orderCode}`, order.shop.name, methodLabel, statusLabel].filter(Boolean).join(" · ")}
        >
            {children}
        </ShipmentCardLayout>
    );
}
