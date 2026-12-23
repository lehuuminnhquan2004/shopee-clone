import type { BuyerOrder } from "../../types/buyerOrder";
import "./BuyerOrderActions.css"

type Props = {
    order: BuyerOrder;
    busy: boolean;        // có đơn nào đang xử lý hành động
    confirming: boolean;  // đơn NÀY đang xử lý
    onConfirmReceived: (orderId: string) => void;
    onBuyAgain: (order: BuyerOrder) => void;
};

export default function BuyerOrderActions({
    order, busy, confirming, onConfirmReceived, onBuyAgain,
}: Props) {
    switch (order.status) {
        case "delivered":
            return (
                <button
                    type="button"
                    className="purchase-order__action purchase-order__action--primary"
                    disabled={busy}
                    aria-busy={confirming}
                    onClick={() => onConfirmReceived(order.id)}
                >
                    {confirming ? "Đang xác nhận..." : "Đã nhận hàng"}
                </button>
            );

        case "cancelled":
        case "completed":
            return (
                <button
                    type="button"
                    className="purchase-order__action purchase-order__action--buy-again"
                    disabled={busy}
                    onClick={() => onBuyAgain(order)}
                >
                    Mua lại
                </button>
            );

        default:
            return null;
    }
}