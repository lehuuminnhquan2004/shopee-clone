import { useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { deliverSimulatedShipment } from "../../api/simulatedShippingApi";
import { getApiErrorMessage } from "../../lib/api";
import "./DeliveryProofDialog.css";

type DeliveryProofDialogProps = {
    shipmentId: string;
    trackingCode: string;
    onDismiss: () => void;
    onDelivered: (message: string) => void;
};

const ALLOWED_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
]);

const MAX_FILE_SIZE = 20 * 1024 * 1024;

export default function DeliveryProofDialog({
    shipmentId,
    trackingCode,
    onDismiss,
    onDelivered,
}: DeliveryProofDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const savingRef = useRef(false);

    const titleId = useId();
    const inputId = useId();
    const hintId = useId();

    const [file, setFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const previewUrlRef = useRef<string | null>(null);
    const [error, setError] = useState<string | null>(null);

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

    //Dọn dẹp ảnh coi trước khi component unmount
    useEffect(() => {
        return () => {
            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }
        };
    }, []);

    function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
        if (savingRef.current) return;

        const selected = event.currentTarget.files?.[0] ?? null;

        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
            previewUrlRef.current = null;
        }

        setError(null);
        setFile(null);
        setPreviewUrl(null);

        if (!selected) return;

        if (!ALLOWED_TYPES.has(selected.type)) {
            event.currentTarget.value = "";
            setError("Vui lòng chọn ảnh JPEG, PNG hoặc WebP.");
            return;
        }

        if (selected.size === 0 || selected.size > MAX_FILE_SIZE) {
            event.currentTarget.value = "";
            setError("Ảnh phải có dung lượng lớn hơn 0 và không quá 20 MB.");
            return;
        }
        const url = URL.createObjectURL(selected);

        previewUrlRef.current = url;
        setFile(selected);
        setPreviewUrl(url);
    }

    function handleDismiss() {
        if (savingRef.current) return;
        onDismiss();
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (savingRef.current) return;

        if (!file) {
            setError("Vui lòng chọn ảnh bằng chứng giao hàng.");
            return;
        }

        savingRef.current = true;
        setSaving(true);
        setError(null);

        let message: string;

        try {
            const result = await deliverSimulatedShipment(
                shipmentId,
                file,
            );

            message = result.message;
        } catch (error) {
            if (!dialogRef.current?.open) return;

            setError(
                getApiErrorMessage(
                    error,
                    "Chưa xác định được kết quả giao hàng. " +
                    "Hãy đóng để tải lại danh sách hoặc thử lại cùng vận đơn.",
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
            onDelivered(message);
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="delivery-proof-dialog"
            aria-labelledby={titleId}
            onCancel={(event) => {
                event.preventDefault();
                handleDismiss();
            }}
        >
            <form onSubmit={handleSubmit} aria-busy={saving}>
                <h2 id={titleId}>Xác nhận giao hàng thành công</h2>

                <p className="delivery-proof-dialog__tracking">
                    Vận đơn: <strong>{trackingCode}</strong>
                </p>

                <label htmlFor={inputId}>
                    Ảnh bằng chứng giao hàng
                </label>

                <input
                    id={inputId}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-describedby={hintId}
                    disabled={saving}
                    onChange={handleFileChange}
                />

                <p id={hintId} className="delivery-proof-dialog__hint">
                    Chọn một ảnh tĩnh JPEG, PNG hoặc WebP, tối đa 20 MB.
                </p>

                {file && previewUrl && (
                    <figure className="delivery-proof-dialog__preview">
                        <img
                            src={previewUrl}
                            alt={`Ảnh bằng chứng đã chọn cho vận đơn ${trackingCode}`}
                        />
                        <figcaption>{file.name}</figcaption>
                    </figure>
                )}

                {error && (
                    <p className="delivery-proof-dialog__error" role="alert">
                        {error}
                    </p>
                )}

                <div className="delivery-proof-dialog__actions">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={handleDismiss}
                    >
                        Đóng
                    </button>

                    <button
                        type="submit"
                        className="delivery-proof-dialog__submit"
                        disabled={saving || !file}
                    >
                        {saving ? "Đang xác nhận..." : "Xác nhận đã giao"}
                    </button>
                </div>
            </form>
        </dialog>
    );
}