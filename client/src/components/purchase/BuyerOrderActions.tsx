import type { BuyerOrder } from "../../types/buyerOrder";
import "./BuyerOrderActions.css"

type Props = {
    order: BuyerOrder;
    busy: boolean;        // có đơn nào đang xử lý hành động
    confirming: boolean;  // đơn NÀY đang xử lý
    onConfirmReceived: (orderId: string) => void;
    onBuyAgain: (order: BuyerOrder) => void;
    onCancelOrder: (order: BuyerOrder) => void;
    onRequestReturn: (order: BuyerOrder) => void
};

export default function BuyerOrderActions({
    order, busy, confirming, onConfirmReceived, onBuyAgain, onCancelOrder, onRequestReturn,
}: Props) {
    switch (order.status) {
        case "delivered":
            return (
                <>
                    <button
                        type="button"
                        className="purchase-order__action purchase-order__action--primary"
                        disabled={busy}
                        aria-busy={confirming}
                        onClick={() => onConfirmReceived(order.id)}
                    >
                        {confirming ? "Đang xác nhận..." : "Đã nhận hàng"}
                    </button>
                    {order.canRequestReturn && (
                        <button
                            type="button"
                            className="purchase-order__action"
                            disabled={busy}
                            onClick={() => onRequestReturn(order)}
                        >
                            Trả hàng / Hoàn tiền
                        </button>
                    )}
                </>

            );

        case "cancelled":
        case "completed":
            return (
                <button
                    type="button"
                    className="purchase-order__action purchase-order__action--primary"
                    disabled={busy}
                    onClick={() => onBuyAgain(order)}
                >
                    Mua lại
                </button>
            );
        case "pending_confirm":
            return order.canCancel ? (
                <button
                    type="button"
                    className="purchase-order__action purchase-order__action--cancel"
                    disabled={busy}
                    onClick={() => onCancelOrder(order)}
                >
                    Hủy đơn
                </button>
            ) : null;

        default:
            return null;
    }
}
