import { useEffect, useRef, useState } from "react";
import type { AdminReturnAction } from "../../api/adminOrderReturnApi";
import type { AdminOrderReturn } from "../../types/orderReturn";
import { formatVnd } from "../../lib/format";

type Props = {
    row: AdminOrderReturn;
    statusLabel: string;
    busy: boolean;
    error: string | null;
    onClose: () => void;
    onAction: (action: AdminReturnAction) => Promise<void>;
};

type PendingDecision = "reject" | "inspect_pass" | "inspect_fail";

export default function AdminOrderReturnDialog({
    row, statusLabel, busy, error, onClose, onAction,
}: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [decision, setDecision] = useState<PendingDecision | null>(null);
    const [reason, setReason] = useState("");
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        dialog.showModal();

        return () => {
            if (dialog.open) dialog.close();
        };
    }, []);

    const inbound = row.shipments.find((s) => s.direction === "return_pickup");

    const forwardDirection =
        row.inspectedAt && row.status === "refunded" && row.refund
            ? "return_to_shop"
            : row.inspectedAt && row.status === "rejected" && !row.refund && row.rejectReason
                ? "return_to_buyer"
                : null;

    const outbound = row.shipments.find((s) => s.direction === forwardDirection);
    const hasWarehouseContact = Boolean(
        outbound?.pickupAddress &&
        outbound.pickupContactName &&
        outbound.pickupContactPhone,
    );

    const canHandOver =
        row.handoverDueAt !== null &&
        now < new Date(row.handoverDueAt).getTime();

    useEffect(() => {
        if (row.status !== "awaiting_return" || !canHandOver) return;

        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [row.status, canHandOver]);

    const needsReason = decision === "reject" || decision === "inspect_fail";

    async function confirmDecision() {
        if (busy || decision === null) return;

        const text = reason.trim();
        if (needsReason && (!text || text.length > 500)) return;

        if (decision === "reject") {
            await onAction({ path: "reject", body: { reason: text } });
        } else if (decision === "inspect_fail") {
            await onAction({
                path: "inspect",
                body: { passed: false, reason: text },
            });
        } else {
            await onAction({ path: "inspect", body: { passed: true } });
        }
    }

    function actionButton(label: string, action: AdminReturnAction) {
        return (
            <button type="button" disabled={busy} onClick={() => void onAction(action)}>
                {label}
            </button>
        );
    }
    return (
        <dialog
            ref={dialogRef}
            className="admin-return-dialog"
            aria-labelledby="admin-return-title"
            onCancel={(event) => {
                event.preventDefault();
                if (!busy) onClose();
            }}
        >
            <header className="admin-returns__card">
                <div>
                    <h2 id="admin-return-title">Trả hàng · {row.order.orderCode}</h2>
                    <p>{row.order.shop.name} · {statusLabel}</p>
                </div>
                <button type="button" onClick={onClose} disabled={busy}>Đóng</button>
            </header>

            <section>
                <h3>Thông tin yêu cầu</h3>
                <p>Lý do trả hàng: {row.reason}</p>
                {row.rejectReason && <p>Lý do từ chối: {row.rejectReason}</p>}

                <ul>
                    {row.order.items.map((item) => (
                        <li key={item.id}>
                            {item.productName}
                            {item.modelName ? ` · ${item.modelName}` : ""}
                            {" "}× {item.quantity}
                        </li>
                    ))}
                </ul>

                {row.refund && <p>Đã hoàn vào ví: {formatVnd(row.refund.amount)}</p>}
            </section>

            <section>
                <h3>Người mua gửi hàng về kho</h3>
                <p>
                    {row.handoverMethod === "pickup"
                        ? "Shipper đến lấy"
                        : row.handoverMethod === "drop_off"
                            ? "Người mua tự mang đến kho"
                            : "Chưa có phương thức bàn giao"}
                </p>
                {inbound && <p>Mã vận đơn: {inbound.trackingCode}</p>}
                {row.handoverDueAt && (
                    <p>Hạn bàn giao: {new Date(row.handoverDueAt).toLocaleString("vi-VN")}</p>
                )}
            </section>

            {forwardDirection && (
                <section>
                    <h3>{forwardDirection === "return_to_shop" ? "Kho gửi về shop" : "Kho gửi lại người mua"}</h3>
                    {row.forwardRecipient ? (
                        <>
                            <p>Người nhận: {row.forwardRecipient.name} · {row.forwardRecipient.phone}</p>
                            <p>Địa chỉ giao hàng: {row.forwardRecipient.address}</p>
                        </>
                    ) : (
                        <p>Vận đơn giao đi chưa có đủ thông tin nhận hàng của shop.</p>
                    )}
                    {outbound ? (
                        <>
                            <p>Mã vận đơn: {outbound.trackingCode}</p>
                            {outbound.pickupAddress && <p>Điểm lấy hàng: {outbound.pickupAddress}</p>}
                        </>
                    ) : (
                        <p>Chưa chuẩn bị vận đơn.</p>
                    )}
                </section>
            )}

            {error && <p role="alert">{error}</p>}

            {decision === null ? (
                <div className="admin-return-dialog__actions">
                    {row.status === "requested" && (
                        <>
                            {actionButton("Duyệt yêu cầu", { path: "approve" })}
                            <button type="button" disabled={busy} onClick={() => setDecision("reject")}>
                                Từ chối
                            </button>
                        </>
                    )}

                    {row.status === "awaiting_return" && canHandOver && inbound?.status === "created" && (
                        <>
                            {row.handoverMethod === "pickup" &&
                                actionButton("Đã lấy hàng từ người mua", { path: "pickup" })}
                            {row.handoverMethod === "drop_off" &&
                                actionButton("Kho đã nhận trực tiếp", { path: "receive" })}
                        </>
                    )}

                    {row.status === "in_transit" && inbound?.status === "in_transit" &&
                        actionButton("Kho đã nhận hàng", { path: "receive" })}

                    {row.status === "received" && inbound?.status === "delivered" && (
                        <>
                            <button type="button" disabled={busy} onClick={() => setDecision("inspect_pass")}>
                                Kiểm tra đạt
                            </button>
                            <button type="button" disabled={busy} onClick={() => setDecision("inspect_fail")}>
                                Kiểm tra không đạt
                            </button>
                        </>
                    )}

                    {forwardDirection && (
                        <>
                            {(!outbound || (outbound.status === "created" && !hasWarehouseContact)) &&
                                actionButton("Chuẩn bị gửi từ kho", { path: "forward/prepare" })}

                            {outbound?.status === "created" && hasWarehouseContact &&
                                actionButton("Đã lấy hàng từ kho", { path: "forward/pickup" })}

                            {outbound?.status === "in_transit" &&
                                actionButton("Đã giao thành công", { path: "forward/deliver" })}
                        </>
                    )}
                </div>
            ) : (
                <form onSubmit={(event) => {
                    event.preventDefault();
                    void confirmDecision();
                }}>
                    {needsReason ? (
                        <label className="admin-return-dialog__reason">
                            {decision === "reject" ? "Lý do từ chối" : "Lý do hàng không đạt"}
                            <textarea
                                value={reason}
                                maxLength={500}
                                rows={4}
                                required
                                disabled={busy}
                                onChange={(event) => setReason(event.target.value)}
                            />
                        </label>
                    ) : (
                        <p>Xác nhận hoàn {formatVnd(row.order.totalAmount)} vào ví người mua?</p>
                    )}

                    <div className="admin-return-dialog__actions">
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                                setDecision(null);
                                setReason("");
                            }}
                        >
                            Quay lại
                        </button>
                        <button type="submit" disabled={busy || (needsReason && !reason.trim())}>
                            {busy ? "Đang xử lý…" : "Xác nhận"}
                        </button>
                    </div>
                </form>
            )}
        </dialog>
    );
}
