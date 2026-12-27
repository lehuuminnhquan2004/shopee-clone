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
    onViewReturn: (orderId: string) => void;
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
    onViewReturn,
}: SellerOrderCardProps) {
    return (
        <article className="seller-order" aria-label={`Đơn ${order.orderCode}`}>
            <header className="seller-order__header">
                <div className="seller-order__recipient">
                    <h2>Người nhận: {order.receiverName}</h2>
                    <time dateTime={order.createdAt}>
                        {dateFormatter.format(
                            new Date(order.createdAt),
                        )}
                    </time>
                </div>

                <span className="seller-order__status" data-status={order.status}>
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
                <p className="seller-order__code">Mã đơn {order.orderCode}</p>
                <div className="seller-order__summary">
                    <div className="seller-order__total">
                        <span>Tổng thanh toán</span>
                        <strong>{formatVnd(order.totalAmount)}</strong>
                    </div>

                    {order.status === "pending_confirm" && (
                        <div className="seller-order__actions">
                            <button
                                type="button"
                                className="seller-order__confirm"
                                onClick={() => onConfirm(order.id)}
                                disabled={actionsDisabled || !shopActive}
                                aria-busy={confirming}
                            >
                                {confirming ? "Đang xác nhận..." : "Xác nhận đơn"}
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
                                disabled={actionsDisabled || !shopActive}
                                onClick={() => onPrepare(order.id)}
                            >
                                Chuẩn bị hàng xong
                            </button>

                            {!shopActive && (
                                <span>Shop hiện không được phép chuẩn bị đơn.</span>
                            )}
                        </div>
                    )}

                    {order.hasReturnRequest && (
                        <div className="seller-order__actions">
                            <button
                                type="button"
                                className="seller-order__view-return"
                                onClick={() => onViewReturn(order.id)}
                            >
                                Xem yêu cầu trả hàng
                            </button>
                        </div>
                    )}
                </div>
            </footer>
        </article>
    );
}
