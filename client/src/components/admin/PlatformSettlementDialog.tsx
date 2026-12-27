import { useEffect, useRef } from "react";
import { formatVnd } from "../../lib/format";
import "./PlatformSettlementDialog.css";

type PlatformSettlementDialogProps = {
    entry: {
        orderCode: string;
        details: string;
        grossAmount: string;
        amount: string;
        netAmount: string;
    };
    onClose: () => void;
};

export default function PlatformSettlementDialog({
    entry,
    onClose,
}: PlatformSettlementDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        dialog.showModal();
        return () => {
            if (dialog.open) dialog.close();
        };
    }, []);

    return (
        <dialog
            ref={dialogRef}
            className="platform-settlement-dialog"
            aria-labelledby="platform-settlement-title"
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
        >
            <h2 id="platform-settlement-title">Chi tiết tất toán</h2>
            <p>Đơn {entry.orderCode} · {entry.details}</p>

            <dl>
                <div>
                    <dt>Tiền hàng trước phí sàn</dt>
                    <dd>{formatVnd(entry.grossAmount)}</dd>
                </div>
                <div>
                    <dt>Phí sàn</dt>
                    <dd>{formatVnd(entry.amount)}</dd>
                </div>
                <div>
                    <dt>Shop thực nhận</dt>
                    <dd><strong>{formatVnd(entry.netAmount)}</strong></dd>
                </div>
            </dl>

            <footer className="platform-settlement-dialog__actions">
                <button
                    type="button"
                    className="platform-settlement-dialog__close"
                    onClick={onClose}
                >
                    Đóng
                </button>
            </footer>
        </dialog>
    );
}
