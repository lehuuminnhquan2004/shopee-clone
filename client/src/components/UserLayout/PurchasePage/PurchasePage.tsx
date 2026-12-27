import { useCallback, useEffect, useRef, useState } from "react";
import { confirmReceivedOrder, getBuyerOrders } from "../../../api/buyerOrderApi";
import type {
    BuyerOrder,
    BuyerOrderItem,
    BuyerOrdersResponse,
    BuyerOrderStatus,
} from "../../../types/buyerOrder";
import "./PurchasePage.css";
import BuyerOrderCard from "../../purchase/BuyerOrderCard";
import { Link, useNavigate } from "react-router";
import { addCartItem } from "../../../api/cartApi";
import ProductReviewDialog from "../../purchase/ProductReviewDialog";
import CartToast from "../../CartToast";
import CancelOrderDialog from "../../purchase/CancelOrderDialog";
import BuyerReturnRequestDialog from "../../purchase/BuyerReturnRequestDialog";
import BuyerReturnTrackingDialog from "../../purchase/BuyerReturnTrackingDialog";

type LoadResult =
    | { page: number; filter: OrderFilter; data: BuyerOrdersResponse }
    | { page: number; filter: OrderFilter; error: string };

const ORDER_TABS = [
    { value: "all", label: "Tất cả" },
    { value: "pending_confirm", label: "Chờ xác nhận" },
    { value: "to_ship", label: "Chờ lấy hàng" },
    { value: "shipping", label: "Đang giao hàng" },
    { value: "delivered", label: "Đã giao" },
    { value: "completed", label: "Hoàn thành" },
    { value: "cancelled", label: "Đã hủy" },
    { value: "return_refund", label: "Trả hàng / Hoàn tiền" },
] as const satisfies readonly {
    value: BuyerOrderStatus | "all";
    label: string;
}[];

type OrderFilter = (typeof ORDER_TABS)[number]["value"];

export default function PurchasePage() {
    const [page, setPage] = useState(1);
    const [result, setResult] = useState<LoadResult | null>(null);

    const [reloadKey, setReloadKey] = useState(0);
    const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const busyRef = useRef(false);
    const filtersRef = useRef<HTMLDivElement>(null);
    const activeFilterRef = useRef<HTMLButtonElement>(null);

    const [filter, setFilter] = useState<OrderFilter>("all");

    const navigate = useNavigate();
    const [buyingAgain, setBuyingAgain] = useState(false);

    const [reviewingItem, setReviewingItem] = useState<BuyerOrderItem | null>(null);
    const [cancelTarget, setCancelTarget] = useState<BuyerOrder | null>(null);
    const [returnTarget, setReturnTarget] = useState<BuyerOrder | null>(null);
    const [trackingTarget, setTrackingTarget] = useState<BuyerOrder | null>(null);
    const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

    const closeToast = useCallback(() => {
        setToast(null);
    }, []);

    function showSuccessToast(message: string) {
        setToast((current) => ({
            id: (current?.id ?? 0) + 1,
            message,
        }));
    }

    useEffect(() => {
        const controller = new AbortController();

        getBuyerOrders(
            page,
            filter === "all" ? undefined : filter,
            controller.signal,
        )
            .then((data) => {
                if (!controller.signal.aborted) {
                    setResult({ page, filter, data });
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setResult({
                        page,
                        filter,
                        error: "Không thể tải đơn mua. Vui lòng thử lại.",
                    });
                }
            });

        return () => controller.abort();
    }, [page, filter, reloadKey]);

    useEffect(() => {
        const filters = filtersRef.current;
        const activeFilter = activeFilterRef.current;
        if (!filters || !activeFilter) return;

        const viewport = filters.getBoundingClientRect();
        const tab = activeFilter.getBoundingClientRect();

        if (tab.left < viewport.left) {
            filters.scrollLeft += tab.left - viewport.left;
        } else if (tab.right > viewport.right) {
            filters.scrollLeft += tab.right - viewport.right;
        }
    }, [filter]);

    const currentResult = result?.page === page && result.filter === filter ? result : null;

    //Xử lý nút đã nhận hàng
    async function handleConfirmReceived(orderId: string): Promise<void> {
        if (busyRef.current) return;

        busyRef.current = true;
        setBusyOrderId(orderId);
        setActionError(null);

        try {
            await confirmReceivedOrder(orderId);

            // Ẩn danh sách cũ trong lúc tải lại trạng thái từ server.
            setResult(null);
            setReloadKey((key) => key + 1);
        } catch {
            setActionError(
                "Không thể xác nhận đã nhận hàng. Vui lòng thử lại.",
            );
        } finally {
            busyRef.current = false;
            setBusyOrderId(null);
        }
    }

    //Xử lý nút mua lại
    async function handleBuyAgain(order: BuyerOrder): Promise<void> {
        if (busyRef.current) return;

        setActionError(null);

        // Kiểm tra trước để tránh thêm một phần đơn khi đã biết có dòng thiếu ID.
        const itemsToAdd: { modelId: string; quantity: number }[] = [];

        for (const item of order.items) {
            if (item.modelId === null) {
                setActionError(
                    `Không thể mua lại cả đơn vì “${item.productName}” không còn biến thể đã mua.`,
                );
                return;
            }

            itemsToAdd.push({
                modelId: item.modelId,
                quantity: item.quantity,
            });
        }

        if (itemsToAdd.length === 0) {
            setActionError("Đơn này không có sản phẩm để mua lại.");
            return;
        }

        busyRef.current = true;
        setBuyingAgain(true);

        let addedCount = 0;

        try {
            for (const item of itemsToAdd) {
                await addCartItem(item);
                addedCount += 1;
            }

            navigate("/cart");
        } catch {
            setActionError(
                `Đã xác nhận thêm ${addedCount}/${itemsToAdd.length} dòng sản phẩm. ` +
                "Vui lòng kiểm tra giỏ hàng trước khi thử lại.",
            );
        } finally {
            window.dispatchEvent(new Event("cart-updated"));
            busyRef.current = false;
            setBuyingAgain(false);
        }
    }

    return (
        <section className="purchase-page">
            <h1 className="purchase-page__title">Đơn mua</h1>

            {actionError && (
                <p
                    className="purchase-page__notice purchase-page__notice--error"
                    role="alert"
                >
                    {actionError} <Link to="/cart">Xem giỏ hàng</Link>
                </p>
            )}

            <div ref={filtersRef} className="purchase-page__filters" role="group" aria-label="Lọc đơn theo trạng thái">
                {ORDER_TABS.map(({ value, label }) => (
                    <button
                        key={value}
                        ref={filter === value ? activeFilterRef : undefined}
                        type="button"
                        aria-pressed={filter === value}
                        onClick={() => {
                            if (filter === value) return;
                            setFilter(value);
                            setPage(1);
                        }}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {!currentResult ? (
                <p className="purchase-page__notice" role="status">Đang tải đơn mua…</p>
            ) : "error" in currentResult ? (
                <p className="purchase-page__notice purchase-page__notice--error" role="alert">
                    {currentResult.error}
                </p>
            ) : (
                <>
                    {currentResult.data.orders.length === 0 && (
                        <p className="purchase-page__notice">Không có đơn hàng trên trang này.</p>
                    )}

                    {currentResult.data.orders.map((order) => (
                        <BuyerOrderCard
                            key={order.id}
                            order={order}
                            busy={busyOrderId !== null || buyingAgain}
                            confirming={busyOrderId === order.id}
                            onConfirmReceived={handleConfirmReceived}
                            onBuyAgain={handleBuyAgain}
                            onReviewItem={setReviewingItem}
                            onCancelOrder={setCancelTarget}
                            onRequestReturn={setReturnTarget}
                            onViewReturn={setTrackingTarget}
                            isReturnTab={filter === "return_refund"}
                        />
                    ))}
                    {currentResult.data.orders.length != 0 &&
                        <nav className="purchase-page__pagination" aria-label="Phân trang đơn mua">
                            <button
                                type="button"
                                disabled={page === 1}
                                onClick={() => setPage(page - 1)}
                            >
                                Trang trước
                            </button>
                            <span> Trang {page} </span>
                            <button
                                type="button"
                                disabled={!currentResult.data.pagination.hasNextPage}
                                onClick={() => setPage(page + 1)}
                            >
                                Trang sau
                            </button>
                        </nav>
                    }
                </>
            )}

            {reviewingItem && (
                <ProductReviewDialog
                    key={reviewingItem.id}
                    item={reviewingItem}
                    onClose={() => setReviewingItem(null)}
                    onSaved={() => {
                        setReviewingItem(null);
                        showSuccessToast("Đánh giá thành công")
                        setResult(null);
                        setReloadKey((key) => key + 1);
                    }}
                />
            )}

            {cancelTarget && (
                <CancelOrderDialog
                    key={cancelTarget.id}
                    order={cancelTarget}
                    onClose={() => setCancelTarget(null)}
                    onSaved={() => {
                        setCancelTarget(null);
                        showSuccessToast("Hủy đơn hàng thành công")
                        setResult(null);
                        setReloadKey((key) => key + 1);
                    }}
                />
            )}

            {returnTarget && (
                <BuyerReturnRequestDialog
                    key={returnTarget.id}
                    order={returnTarget}
                    onClose={() => setReturnTarget(null)}
                    onSaved={() => {
                        setReturnTarget(null);
                        showSuccessToast("Đã gửi yêu cầu trả hàng");
                        setFilter("return_refund");
                        setPage(1);
                        setResult(null);
                        setReloadKey((key) => key + 1);
                    }}
                />
            )}

            {trackingTarget && (
                <BuyerReturnTrackingDialog
                    key={trackingTarget.id}
                    orderId={trackingTarget.id}
                    onClose={() => setTrackingTarget(null)}
                />
            )}

            {toast && (
                <CartToast
                    key={toast.id}
                    kind="success"
                    message={toast.message}
                    duration={2000}
                    onClose={closeToast}
                />
            )}

        </section>
    );
}
