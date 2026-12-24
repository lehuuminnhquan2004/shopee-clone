import { formatVnd } from "../../lib/format";
import { STATUS_LABELS } from "../../lib/orderStatus";
import type { BuyerOrder, BuyerOrderItem } from "../../types/buyerOrder";
import BuyerOrderActions from "./BuyerOrderActions";


type Props = {
    order: BuyerOrder;
    busy: boolean;
    confirming: boolean;
    onConfirmReceived: (orderId: string) => void;
    onBuyAgain: (order: BuyerOrder) => void;
    onReviewItem: (item: BuyerOrderItem) => void;
    onCancelOrder: (order: BuyerOrder) => void;
};

export default function BuyerOrderCard({ order, onReviewItem, ...actionProps }: Props) {
    return (
        <article className="purchase-order" key={order.id}>
            <header className="purchase-order__header">
                <div>
                    <h2>{order.shopName}</h2>
                    <p>Mã đơn {order.orderCode}</p>
                </div>
                <p className="purchase-order__status" data-status={order.status}>
                    {STATUS_LABELS[order.status]}
                </p>
            </header>

            <ul className="purchase-order__items">
                {order.items.map((item) => (
                    <li className="purchase-order__item" key={item.id}>
                        {item.imageUrl ? (
                            <img
                                className="purchase-order__photo"
                                src={item.imageUrl}
                                alt=""
                                loading="lazy"
                            />
                        ) : (
                            <span className="purchase-order__photo purchase-order__photo--empty">
                                Chưa có ảnh
                            </span>
                        )}
                        <div className="purchase-order__item-details">
                            <strong>{item.productName}</strong>
                            {item.modelName && <p>Phân loại: {item.modelName}</p>}
                            <p>Số lượng: {item.quantity}</p>
                            {order.status === "completed" && item.isReviewed && (
                                <p>Đã đánh giá</p>
                            )}
                        </div>
                        <strong className="purchase-order__unit-price">
                            {formatVnd(item.unitPrice)}
                        </strong>
                        {item.canReview && (
                            <button
                                type="button"
                                className="purchase-order__action purchase-order__review-action"
                                disabled={actionProps.busy}
                                onClick={() => onReviewItem(item)}
                            >
                                Đánh giá
                            </button>
                        )}
                    </li>
                ))}
            </ul>

            <p className="purchase-order__total">
                Thành tiền{" "}
                <strong>
                    {formatVnd(order.totalAmount)}
                </strong>
            </p>
            <div className="purchase-order__actions">
                <BuyerOrderActions order={order} {...actionProps} />
            </div>
        </article>
    );
}
