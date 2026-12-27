import { useEffect, useRef, useState } from "react";
import { getBuyerReturnRequest } from "../../api/buyerOrderApi";
import { getApiErrorMessage } from "../../lib/api";
import type { BuyerReturnRequestDetail } from "../../types/buyerOrder";
import { buildReturnTimeline } from "./buyerReturnTimeline";
import "./BuyerOrderActions.css";
import "./BuyerReturnTrackingDialog.css";

type Props = {
    orderId: string;
    onClose: () => void;
};

const dateTime = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
});

function HandoverGuide({ detail }: { detail: BuyerReturnRequestDetail }) {
    const code = detail.shipments.find((s) => s.direction === "return_pickup")?.trackingCode;
    const due = detail.handoverDueAt
        ? dateTime.format(new Date(detail.handoverDueAt))
        : "hạn bàn giao";

    return (
        <div className="return-tracking__guide">
            <p>Ghi mã vận đơn lên kiện hàng: <strong>{code ?? "Chưa có mã"}</strong></p>
            {detail.handoverMethod === "drop_off" ? (
                <>
                    <p>Mang hàng đến kho trước {due}.</p>
                    <p>{detail.warehouseAddress ?? "Địa chỉ kho chưa được cập nhật."}</p>
                </>
            ) : (
                <p>Đóng gói và chờ đơn vị vận chuyển đến lấy. Hạn bàn giao: {due}.</p>
            )}
        </div>
    );
}

export default function BuyerReturnTrackingDialog({ orderId, onClose }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [detail, setDetail] = useState<BuyerReturnRequestDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        dialog.showModal();

        return () => {
            if (dialog.open) dialog.close();
        };
    }, []);

    useEffect(() => {
        const controller = new AbortController();

        getBuyerReturnRequest(orderId, controller.signal)
            .then((data) => {
                if (!controller.signal.aborted) setDetail(data);
            })
            .catch((err) => {
                if (controller.signal.aborted) return;
                setError(getApiErrorMessage(err, "Không thể tải yêu cầu trả hàng."));
            });

        return () => controller.abort();
    }, [orderId, attempt]);

    return (
        <dialog
            ref={dialogRef}
            className="return-tracking"
            aria-labelledby="return-tracking-title"
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
        >
            <h2 id="return-tracking-title">Theo dõi trả hàng</h2>
            {detail && <p>Mã đơn {detail.orderCode}</p>}

            {!detail && !error && <p role="status">Đang tải…</p>}

            {error && (
                <div>
                    <p role="alert">{error}</p>
                    <button
                        type="button"
                        className="purchase-order__action"
                        onClick={() => {
                            setError(null);
                            setAttempt((value) => value + 1);
                        }}
                    >
                        Thử lại
                    </button>
                </div>
            )}

            {detail && (
                <ol className="return-tracking__timeline">
                    {buildReturnTimeline(detail).map((step) => (
                        <li key={step.id}>
                            <strong>{step.label}</strong>
                            <time dateTime={step.at}>{dateTime.format(new Date(step.at))}</time>
                            {step.note && <p>{step.note}</p>}
                            {step.id === "approved" && detail.status === "awaiting_return" && (
                                <HandoverGuide detail={detail} />
                            )}
                            {step.id === "refunded" && <a href="/account/wallet">Xem ví</a>}
                        </li>
                    ))}
                </ol>
            )}

            <div className="return-tracking__actions">
                <button type="button" className="purchase-order__action" onClick={onClose}>
                    Đóng
                </button>
            </div>
        </dialog>
    );
}