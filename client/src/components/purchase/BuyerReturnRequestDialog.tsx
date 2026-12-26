import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { requestBuyerOrderReturn } from "../../api/buyerOrderApi";
import { getApiErrorMessage } from "../../lib/api";
import type { BuyerOrder } from "../../types/buyerOrder";
import type { HandoverMethod } from "../../types/shipment";
import "./CancelOrderDialog.css";

type Props = {
    order: BuyerOrder;
    onClose: () => void;
    onSaved: () => void;
};

const HANDOVER_OPTIONS = [
    { value: "pickup", label: "Để shipper đến lấy" },
    { value: "drop_off", label: "Tự mang hàng đến kho" },
] as const satisfies readonly { value: HandoverMethod; label: string }[];

const MAX_REASON_LENGTH = 500;

export default function BuyerReturnRequestDialog({ order, onClose, onSaved }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const [reason, setReason] = useState("");
    const [handoverMethod, setHandoverMethod] = useState<HandoverMethod | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const trimmedReason = reason.trim();
    const canSubmit =
        trimmedReason.length > 0 &&
        trimmedReason.length <= MAX_REASON_LENGTH &&
        handoverMethod !== null;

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
        if (saving || !canSubmit || handoverMethod === null) return;

        setSaving(true);
        setError(null);

        try {
            await requestBuyerOrderReturn(order.id, {
                reason: trimmedReason,
                handoverMethod,
            });
        } catch (error) {
            setError(getApiErrorMessage(error, "Không thể gửi yêu cầu trả hàng."));
            return;
        } finally {
            setSaving(false);
        }

        onSaved();
    }

    return (
        <dialog
            ref={dialogRef}
            className="cancel-order-dialog"
            aria-labelledby={titleId}
            onCancel={(event) => {
                event.preventDefault();
                if (!saving) onClose();
            }}
        >
            <header className="cancel-order-dialog__header">
                <h2 id={titleId}>Yêu cầu trả hàng / Hoàn tiền</h2>
                <p>Mã đơn <span>{order.orderCode}</span></p>
            </header>

            <form onSubmit={handleSubmit} aria-busy={saving}>
                <div className="cancel-order-dialog__body">
                    <p className="cancel-order-dialog__notice">
                        Yêu cầu áp dụng cho toàn bộ sản phẩm trong đơn.
                    </p>

                    <label className="cancel-order-dialog__field">
                        Lý do trả hàng
                        <textarea
                            rows={3}
                            maxLength={MAX_REASON_LENGTH}
                            required
                            value={reason}
                            disabled={saving}
                            onChange={(event) => setReason(event.target.value)}
                        />
                        <small>{reason.length}/{MAX_REASON_LENGTH}</small>
                    </label>

                    <div className="cancel-order-dialog__picker">
                        <fieldset disabled={saving}>
                            <legend>Cách bàn giao hàng trả</legend>
                            {HANDOVER_OPTIONS.map(({ value, label }) => (
                                <label key={value}>
                                    <input
                                        type="radio"
                                        name="return-handover-method"
                                        value={value}
                                        checked={handoverMethod === value}
                                        onChange={() => setHandoverMethod(value)}
                                    />
                                    {label}
                                </label>
                            ))}
                        </fieldset>
                    </div>

                    {error && <p className="cancel-order-dialog__error" role="alert">{error}</p>}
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
                        {saving ? "Đang gửi…" : "Gửi yêu cầu"}
                    </button>
                </footer>
            </form>
        </dialog>
    );
}
