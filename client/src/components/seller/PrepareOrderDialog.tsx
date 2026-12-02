import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { HandoverMethod } from "../../types/shipment";
import { prepareSellerOrder } from "../../api/sellerApi";
import { getApiErrorMessage } from "../../lib/api";
import "./PrepareOrderDialog.css";

type PrepareOrderDialogProps = {
    orderId: string;
    orderCode: string;
    onDismiss: () => void;
    onPrepared: (message: string) => void;
};

export default function PrepareOrderDialog({
    orderId,
    orderCode,
    onDismiss,
    onPrepared,
}: PrepareOrderDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    const [handoverMethod, setHandoverMethod] =useState<HandoverMethod>("pickup");

    const [saving, setSaving] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const savingRef = useRef(false);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        dialog.showModal();

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        return () => {
            dialog.close();
            document.body.style.overflow = previousOverflow;
        };
    }, []);

    function handleDismiss() {
        if (savingRef.current) return;
        onDismiss();
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (savingRef.current) return;

        savingRef.current = true;
        setSaving(true);
        setSubmitError(null);

        let successMessage: string;

        try {
            const result = await prepareSellerOrder(orderId, {
                handoverMethod,
            });

            successMessage = result.message;
        } catch (error) {
            if (!dialogRef.current?.open) return;

            setSubmitError(
                getApiErrorMessage(
                    error,
                    "Chưa nhận được kết quả. Hãy đóng để tải lại danh sách, " +
                    "hoặc thử lại với cùng cách bàn giao.",
                ),
            );

            return;
        } finally {
            savingRef.current = false;

            if (dialogRef.current?.open) {
                setSaving(false);
            }
        }

        
        if (dialogRef.current?.open) {
            onPrepared(successMessage);
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="prepare-order-dialog"
            aria-labelledby="prepare-order-title"
            onCancel={(event) => {
                event.preventDefault();
                handleDismiss();
            }}
        >
            <form onSubmit={handleSubmit} aria-busy={saving}>
                <h2 id="prepare-order-title">Chuẩn bị hàng xong</h2>

                <p>Đơn hàng: {orderCode}</p>
                <p>
                    Chỉ xác nhận khi hàng đã được đóng gói và sẵn sàng
                    bàn giao.
                </p>

                <fieldset disabled={saving}>
                    <legend>Cách bàn giao hàng</legend>

                    <label className="prepare-order-dialog__option">
                        <input
                            type="radio"
                            name="handoverMethod"
                            value="pickup"
                            checked={handoverMethod === "pickup"}
                            onChange={() => setHandoverMethod("pickup")}
                        />
                        Đơn vị vận chuyển đến lấy hàng
                    </label>

                    <label className="prepare-order-dialog__option">
                        <input
                            type="radio"
                            name="handoverMethod"
                            value="drop_off"
                            checked={handoverMethod === "drop_off"}
                            onChange={() => setHandoverMethod("drop_off")}
                        />
                        Tự mang hàng đến điểm gửi
                    </label>
                </fieldset>

                {handoverMethod === "pickup" && (
                    <p>
                        Sử dụng địa chỉ lấy hàng đã thiết lập cho shop.
                    </p>
                )}

                {submitError && (
                    <p
                        role="alert"
                        className="prepare-order-dialog__error"
                    >
                        {submitError}
                    </p>
                )}

                <div className="prepare-order-dialog__actions">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={handleDismiss}
                    >
                        Đóng
                    </button>

                    <button type="submit" disabled={saving}>
                        {saving ? "Đang xác nhận..." : "Xác nhận"}
                    </button>
                </div>
            </form>
        </dialog>
    );
}