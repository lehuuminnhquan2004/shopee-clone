import { useEffect, useRef, useState, type FormEvent } from "react";
import { getApiErrorMessage } from "../../lib/api";
import "./CancelOrderDialog.css";
import { cancelBuyerOrder } from "../../api/buyerOrderApi";
import type { BuyerOrder } from "../../types/buyerOrder";

type Props = {
    order: BuyerOrder;
    onClose: () => void;
    onSaved: () => void;
};

const OTHER_REASON = "other";

const CANCEL_REASONS = [
    "Muốn thay đổi địa chỉ giao hàng",
    "Muốn nhập/thay đổi mã giảm giá",
    "Muốn thay đổi sản phẩm (kích thước, màu sắc, số lượng…)",
    "Thủ tục thanh toán quá rắc rối",
    "Tìm thấy giá rẻ hơn ở chỗ khác",
    "Đổi ý, không muốn mua nữa",
];

export default function CancelOrderDialog({
    order,
    onClose,
    onSaved,
}: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const pickerRef = useRef<HTMLDetailsElement>(null);
    const [selectedReason, setSelectedReason] = useState("");
    const [otherReason, setOtherReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const isOther = selectedReason === OTHER_REASON;
    const reason = (isOther ? otherReason : selectedReason).trim();
    const canSubmit = reason.length > 0 && reason.length <= 255;

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        dialog.showModal();

        return () => {
            if (dialog.open) dialog.close();
        };
    }, []);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!canSubmit || saving) return;

        setSaving(true);
        setError(null);

        try {
            await cancelBuyerOrder(order.id, reason);
            onSaved();
        } catch (error) {
            setError(getApiErrorMessage(error, "Không thể hủy đơn hàng."));
        } finally {
            setSaving(false);
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="cancel-order-dialog"
            aria-labelledby="cancel-order-title"
            onCancel={(event) => {
                event.preventDefault();
                if (!saving) onClose();
            }}
        >
            <header className="cancel-order-dialog__header">
                <h2 id="cancel-order-title">Hủy đơn hàng</h2>
                <p>
                    Mã đơn <span>{order.orderCode}</span>
                </p>
            </header>

            <form onSubmit={handleSubmit} aria-busy={saving}>
                <div className="cancel-order-dialog__body">
                    <p className="cancel-order-dialog__notice">
                        Sau khi xác nhận, bạn không thể hoàn tác thao tác này.
                    </p>

                    <div className="cancel-order-dialog__field">
                        Lý do hủy
                        <details ref={pickerRef} className="cancel-order-dialog__picker">
                            <summary>
                                {isOther ? "Khác" : selectedReason || "Chọn lý do hủy"}
                            </summary>
                            <fieldset disabled={saving} aria-label="Lý do hủy">
                                {[...CANCEL_REASONS, OTHER_REASON].map((item) => (
                                    <label key={item}>
                                        <input
                                            type="radio"
                                            name="cancel-reason"
                                            value={item}
                                            checked={selectedReason === item}
                                            onChange={() => setSelectedReason(item)}
                                            onClick={(event) => {
                                                // detail = 0 khi chọn bằng phím mũi tên: giữ danh sách mở
                                                if (event.detail > 0 && pickerRef.current) {
                                                    pickerRef.current.open = false;
                                                }
                                            }}
                                        />
                                        {item === OTHER_REASON ? "Khác" : item}
                                    </label>
                                ))}
                            </fieldset>
                        </details>
                    </div>

                    {isOther && (
                        <label className="cancel-order-dialog__field">
                            Nhập lý do khác
                            <textarea
                                rows={3}
                                maxLength={255}
                                required
                                autoFocus
                                placeholder="Cho shop biết lý do của bạn…"
                                value={otherReason}
                                disabled={saving}
                                onChange={(event) => setOtherReason(event.target.value)}
                            />
                            <small>{otherReason.length}/255</small>
                        </label>
                    )}

                    {error && (
                        <p className="cancel-order-dialog__error" role="alert">
                            {error}
                        </p>
                    )}
                </div>

                <footer className="cancel-order-dialog__actions">
                    <button type="button" disabled={saving} onClick={onClose}>
                        Quay lại
                    </button>
                    <button
                        type="submit"
                        className="cancel-order-dialog__confirm"
                        disabled={!canSubmit || saving}
                    >
                        {saving ? "Đang hủy…" : "Xác nhận hủy đơn"}
                    </button>
                </footer>
            </form>
        </dialog>
    );
}