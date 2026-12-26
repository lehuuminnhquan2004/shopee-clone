import { useEffect, useRef, useState } from "react";
import type { AdminOrderReturn, AdminOrderReturnsResponse, AdminReturnQueue, OrderReturnStatus } from "../../types/orderReturn";
import { getAdminOrderReturns, updateAdminOrderReturn, type AdminReturnAction } from "../../api/adminOrderReturnApi";
import { getApiErrorMessage } from "../../lib/api";
import { formatVnd } from "../../lib/format";
import AdminOrderReturnDialog from "../../components/admin/AdminOrderReturnDialog";
import "./AdminOrderReturnsPage.css"

const TABS = [
    { value: "requested", label: "Chờ duyệt" },
    { value: "awaiting_return", label: "Chờ bàn giao" },
    { value: "in_transit", label: "Đang về kho" },
    { value: "received", label: "Chờ kiểm tra" },
    { value: "forward", label: "Gửi hàng từ kho" },
    { value: "all", label: "Tất cả" },
] as const satisfies readonly { value: AdminReturnQueue; label: string }[];

const STATUS_LABELS: Record<OrderReturnStatus, string> = {
    requested: "Chờ duyệt",
    awaiting_return: "Chờ bàn giao",
    in_transit: "Đang về kho",
    received: "Chờ kiểm tra",
    refunded: "Đã hoàn tiền",
    rejected: "Bị từ chối",
    cancelled: "Đã hủy do quá hạn",
};

export default function AdminOrderReturnsPage() {
    const [queue, setQueue] = useState<AdminReturnQueue>("requested");
    const [page, setPage] = useState(1);
    const [reloadKey, setReloadKey] = useState(0);
    const [result, setResult] = useState<AdminOrderReturnsResponse | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);

    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const busyRef = useRef(false);

    const selected = result?.returns.find((row) => row.id === selectedId);

    function changePage(nextPage: number) {
        setResult(null);
        setLoadError(null);
        setPage(nextPage);
    }

    function reload() {
        setResult(null);
        setLoadError(null);
        setReloadKey((key) => key + 1);
    }

    async function handleAction(row: AdminOrderReturn, action: AdminReturnAction) {
        if (busyRef.current) return;

        busyRef.current = true;
        setBusy(true);
        setActionError(null);

        try {
            await updateAdminOrderReturn(row.order.id, action);
            setSelectedId(null);

            reload();
        } catch (error) {
            setActionError(
                getApiErrorMessage(error, "Không thể cập nhật yêu cầu trả hàng."),
            );
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    }


    useEffect(() => {
        const controller = new AbortController();

        getAdminOrderReturns(queue, page, controller.signal)
            .then((data) => {
                if (controller.signal.aborted) return;

                if (page > 1 && data.returns.length === 0) {
                    setPage(page - 1);
                    return;
                }

                setResult(data);
            })
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    setLoadError(
                        getApiErrorMessage(error, "Không thể tải yêu cầu trả hàng."),
                    );
                }
            });

        return () => controller.abort();
    }, [queue, page, reloadKey]);



    return (
        <section className="admin-returns">
            <h1>Trả hàng / Hoàn tiền</h1>

            <div className="admin-returns__tabs" role="group" aria-label="Lọc yêu cầu trả hàng">
                {TABS.map((tab) => (
                    <button
                        key={tab.value}
                        type="button"
                        aria-pressed={queue === tab.value}
                        onClick={() => {
                            if (queue === tab.value) return;
                            setQueue(tab.value);
                            changePage(1);
                        }}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {loadError ? (
                <div>
                    <p role="alert">{loadError}</p>
                    <button type="button" onClick={reload}>Thử lại</button>
                </div>
            ) : result === null ? (
                <p role="status">Đang tải yêu cầu trả hàng…</p>
            ) : (
                <>
                    {result.returns.length === 0 && (
                        <p>Không có yêu cầu trong tab này.</p>
                    )}

                    <div className="admin-returns__list">
                        {result.returns.map((row) => (
                            <article key={row.id} className="admin-returns__card">
                                <div>
                                    <h2>Đơn {row.order.orderCode}</h2>
                                    <p>{row.order.shop.name} · {formatVnd(row.order.totalAmount)}</p>
                                    <p>{new Date(row.requestedAt).toLocaleString("vi-VN")}</p>
                                    <span className="admin-returns__status">
                                        {STATUS_LABELS[row.status]}
                                    </span>
                                </div>

                                <button
                                    type="button"
                                    aria-haspopup="dialog"
                                    onClick={() => {
                                        setActionError(null);
                                        setSelectedId(row.id);
                                    }}
                                >
                                    Xem chi tiết
                                </button>
                            </article>
                        ))}
                    </div>

                    {(page > 1 || result.pagination.hasNextPage) && (
                        <nav className="admin-returns__pagination" aria-label="Phân trang yêu cầu trả hàng">
                            <button type="button" disabled={page <= 1} onClick={() => changePage(page - 1)}>
                                Trang trước
                            </button>
                            <span>Trang {page}</span>
                            <button
                                type="button"
                                disabled={!result.pagination.hasNextPage}
                                onClick={() => changePage(page + 1)}
                            >
                                Trang sau
                            </button>
                        </nav>
                    )}
                </>
            )}

            {selected && (
                <AdminOrderReturnDialog
                    key={selected.id}
                    row={selected}
                    statusLabel={STATUS_LABELS[selected.status]}
                    busy={busy}
                    error={actionError}
                    onClose={() => setSelectedId(null)}
                    onAction={(action) => handleAction(selected, action)}
                />
            )}
        </section>
    );
}
