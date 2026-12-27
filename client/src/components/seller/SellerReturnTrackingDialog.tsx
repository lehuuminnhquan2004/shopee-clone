import { useEffect, useRef, useState } from "react";
import { getSellerOrderReturn } from "../../api/sellerApi";
import { getApiErrorMessage } from "../../lib/api";
import { formatVnd } from "../../lib/format";

import { buildSellerReturnTimeline } from "./sellerReturnTimeline";
import "../purchase/BuyerReturnTrackingDialog.css";
import type { SellerOrderReturnDetail } from "../../types/sellerOrder";

const dateTime = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
});

function SettlementSummary({ detail }: { detail: SellerOrderReturnDetail }) {
    const { request, refund, settlement } = detail;

    if (refund) {
        return <p>Đã hoàn tiền cho người mua: <strong>{formatVnd(refund.amount)}</strong></p>;
    }

    if (settlement) {
        return (
            <p>
                Đã tất toán: <strong>+{formatVnd(settlement.netAmount)}</strong>
                {" · "}
                <time dateTime={settlement.settledAt}>
                    {dateTime.format(new Date(settlement.settledAt))}
                </time>
            </p>
        );
    }

    const isPendingReturn = ["requested", "awaiting_return", "in_transit", "received"]
        .includes(request.status);

    return <p>{isPendingReturn ? "Tạm giữ tất toán" : "Chưa tất toán"}</p>;
}

function SellerReturnDetails({ detail }: { detail: SellerOrderReturnDetail }) {
    const shipment = detail.returnToShopShipment;
    const waitingForShipment = detail.refund !== null &&
        (shipment === null || shipment.status === "created");

    return (
        <>
            <p>Mã đơn: <strong>{detail.orderCode}</strong></p>
            <p>Lý do trả hàng: {detail.request.reason}</p>

            <section aria-labelledby="seller-return-settlement">
                <h3 id="seller-return-settlement">Tình trạng tất toán</h3>
                <SettlementSummary detail={detail} />
            </section>

            {(shipment || waitingForShipment) && (
                <section aria-labelledby="seller-return-shipment">
                    <h3 id="seller-return-shipment">Vận đơn về shop</h3>
                    {shipment && <p>Mã vận đơn: <strong>{shipment.trackingCode}</strong></p>}
                    {waitingForShipment && <p>Chờ kho gửi hàng về shop.</p>}
                </section>
            )}

            <section aria-labelledby="seller-return-timeline">
                <h3 id="seller-return-timeline">Dòng thời gian</h3>
                <ol className="return-tracking__timeline">
                    {buildSellerReturnTimeline(detail).map((step) => (
                        <li key={step.id}>
                            <strong>{step.label}</strong>
                            <time dateTime={step.at}>
                                {dateTime.format(new Date(step.at))}
                            </time>
                            {step.note && <p>{step.note}</p>}
                        </li>
                    ))}
                </ol>
            </section>
        </>
    );
}

type Props = {
    orderId: string;
    onClose: () => void;
};

export default function SellerReturnTrackingDialog({ orderId, onClose }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [detail, setDetail] = useState<SellerOrderReturnDetail | null>(null);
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

        getSellerOrderReturn(orderId, controller.signal)
            .then((data) => {
                if (!controller.signal.aborted) setDetail(data);
            })
            .catch((apiError) => {
                if (controller.signal.aborted) return;
                setError(getApiErrorMessage(apiError, "Không thể tải yêu cầu trả hàng."));
            });

        return () => controller.abort();
    }, [orderId, attempt]);

    return (
        <dialog
            ref={dialogRef}
            className="return-tracking"
            aria-labelledby="seller-return-title"
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
        >
            <h2 id="seller-return-title">Theo dõi trả hàng</h2>

            {!detail && !error && <p role="status">Đang tải yêu cầu trả hàng…</p>}

            {error && (
                <>
                    <p role="alert">{error}</p>
                    <button
                        type="button"
                        onClick={() => {
                            setError(null);
                            setAttempt((value) => value + 1);
                        }}
                    >
                        Thử lại
                    </button>
                </>
            )}

            {detail && <SellerReturnDetails detail={detail} />}

            <div className="return-tracking__actions">
                <button type="button" onClick={onClose}>Đóng</button>
            </div>
        </dialog>
    );
}