import type { SellerOrder } from "../../types/sellerOrder";
import { formatVnd } from "../../lib/format";
import "./SellerOrderCard.css";

type SellerOrderCardProps = {
    order: SellerOrder;
    statusLabel: string;
    shopActive: boolean;
    confirming: boolean;
    actionsDisabled: boolean;
    onConfirm: (orderId: string) => void;
    onPrepare: (orderId: string) => void;
};

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
});

// Card hiển thị dữ liệu và báo thao tác về trang cha qua callback.
export default function SellerOrderCard({
    order,
    statusLabel,
    shopActive,
    confirming,
    actionsDisabled,
    onConfirm,
    onPrepare,
}: SellerOrderCardProps) {
    return (
        <article
            className="seller-panel seller-order"
        >
            <header className="seller-order__header">
                <div>
                    <h2>Đơn {order.orderCode}</h2>

                    <p>
                        Người nhận: {order.receiverName}
                    </p>

                    <time dateTime={order.createdAt}>
                        {dateFormatter.format(
                            new Date(order.createdAt),
                        )}
                    </time>
                </div>

                <span className="seller-order__status">
                    {statusLabel}
                </span>
            </header>

            <ul className="seller-order__items">
                {order.items.map((item) => (
                    <li
                        key={item.id}
                        className="seller-order__item"
                    >
                        {item.imageUrl ? (
                            <img
                                src={item.imageUrl}
                                alt={item.productName}
                                className="seller-order__image"
                            />
                        ) : (
                            <div className="seller-order__placeholder">
                                Chưa có ảnh
                            </div>
                        )}

                        <div className="seller-order__info">
                            <h3>{item.productName}</h3>

                            {item.modelName && (
                                <p>
                                    Phân loại: {item.modelName}
                                </p>
                            )}

                            {item.sku && (
                                <p>SKU: {item.sku}</p>
                            )}

                            <p>
                                {formatVnd(item.unitPrice)}
                                {" × "}
                                {item.quantity}
                            </p>
                        </div>

                        <strong>
                            {formatVnd(item.lineTotal)}
                        </strong>
                    </li>
                ))}
            </ul>

            <footer className="seller-order__footer">
                <span>Tổng thanh toán</span>

                <strong>
                    {formatVnd(order.totalAmount)}
                </strong>
            </footer>
            {order.status === "pending_confirm" && (
                <div className="seller-order__actions">
                    <button
                        type="button"
                        className="seller-order__confirm"
                        onClick={() => onConfirm(order.id)}
                        disabled={
                            actionsDisabled ||
                            !shopActive
                        }
                        aria-busy={confirming}
                    >
                        {confirming
                            ? "Đang xác nhận..."
                            : "Xác nhận đơn"}
                    </button>

                    {!shopActive && (
                        <span>Shop hiện không được phép xác nhận đơn.</span>
                    )}
                </div>
            )}
            {order.status === "to_ship" && order.shipment === null && (
                <div className="seller-order__actions">
                    <button
                        type="button"
                        className="seller-order__confirm"
                        disabled={
                            actionsDisabled ||
                            !shopActive
                        }
                        onClick={() => onPrepare(order.id)}
                    >
                        Chuẩn bị hàng xong
                    </button>

                    {!shopActive && (
                        <span>Shop hiện không được phép chuẩn bị đơn.</span>
                    )}
                </div>
            )}
        </article>
    );
}
