import { useCallback, useEffect, useRef, useState } from "react";
import type { OrderStatus } from "../../types/checkout";
import type { GetSellerOrdersResponse, PreparationFilter, SellerOrdersQuery } from "../../types/sellerOrder";
import { getApiErrorMessage } from "../../lib/api";
import axios from "axios";
import { confirmSellerOrder, getSellerOrders } from "../../api/sellerApi";
import "./SellerOrderPage.css"
import { useOutletContext } from "react-router";
import type { SellerShop } from "../../types/shop";
import CartToast from "../../components/CartToast";
import PrepareOrderDialog from "../../components/seller/PrepareOrderDialog";
import SellerOrderCard from "../../components/seller/SellerOrderCard";
import SellerReturnTrackingDialog from "../../components/seller/SellerReturnTrackingDialog";

type PreparationTab = PreparationFilter | "all";

const preparationOptions: {
    value: PreparationTab;
    label: string;
}[] = [
        { value: "all", label: "Tất cả" },
        { value: "unprocessed", label: "Chưa xử lý" },
        { value: "processed", label: "Đã xử lý" },
    ];

const statusLabels: Record<OrderStatus, string> = {
    pending_payment: "Chờ thanh toán",
    pending_confirm: "Chờ xác nhận",
    to_ship: "Chờ lấy hàng",
    shipping: "Đang giao",
    delivered: "Đã giao",
    completed: "Hoàn thành",
    cancelled: "Đã hủy",
    return_refund: "Trả hàng / Hoàn tiền",
};
const statuses = Object.keys(statusLabels) as OrderStatus[];

export default function SellerOrdersPage() {
    const [status, setStatus] = useState<OrderStatus | "all">("all");
    const [preparation, setPreparation] = useState<PreparationTab>("all");
    const [page, setPage] = useState(1);
    const [retryCount, setRetryCount] = useState(0);

    const [data, setData] = useState<GetSellerOrdersResponse | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const { shop } = useOutletContext<{ shop: SellerShop }>();

    const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
    const confirmingRef = useRef(false);
    const mountedRef = useRef(false);

    const [viewingReturnOrderId, setViewingReturnOrderId] = useState<string | null>(null);

    //State cho dialog chuẩn bị đơn hàng shipment
    const [preparingOrder, setPreparingOrder] = useState<{ id: string; orderCode: string; } | null>(null);

    const [toast, setToast] = useState<{
        id: number;
        message: string;
        kind: "success" | "error";
    } | null>(null);

    const toastIdRef = useRef(0);

    const closeToast = useCallback(() => {
        setToast(null);
    }, []);

    useEffect(() => {
        mountedRef.current = true;

        return () => {
            mountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        const controller = new AbortController();

        async function loadOrders() {
            setLoading(true);
            setError(null);
            setData(null);

            try {
                const query: SellerOrdersQuery = {
                    page,
                    limit: 20,
                };

                // "all" chỉ dùng ở giao diện, không gửi lên API.
                if (status !== "all") {
                    query.status = status;
                }
                if (status === "to_ship" && preparation !== "all") {
                    query.preparation = preparation;
                }

                const result = await getSellerOrders(
                    query,
                    controller.signal,
                );

                if (controller.signal.aborted) return;

                // Danh sách có thể giảm trong lúc đang chuyển trang.
                const lastPage = Math.max(1, result.pagination.totalPages);

                if (page > lastPage) {
                    setPage(lastPage);
                    return;
                }

                setData(result);
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    axios.isCancel(error)
                ) {
                    return;
                }

                setError(
                    getApiErrorMessage(
                        error,
                        "Không thể tải danh sách đơn hàng.",
                    ),
                );
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        void loadOrders();

        return () => controller.abort();
    }, [page, status, preparation, retryCount]);

    //Xử lý thay đổi lọc trạng thái đơn hàng
    function handleStatusChange(nextStatus: OrderStatus | "all") {
        if (confirmingRef.current || nextStatus === status) {
            return;
        }

        setLoading(true);
        setStatus(nextStatus);
        setPreparation("all");
        setPage(1);
    }

    //Xử lý thay đổi lọc trạng thái đơn xử lý trong to_ship
    function handlePreparationChange(nextPreparation: PreparationTab) {
        if (
            confirmingRef.current ||
            status !== "to_ship" ||
            nextPreparation === preparation
        ) {
            return;
        }

        setLoading(true);
        setPreparation(nextPreparation);
        setPage(1);
    }

    //Xử lý thay đổi trang
    function handlePageChange(nextPage: number) {
        if (
            loading ||
            !data ||
            nextPage === page ||
            nextPage < 1 ||
            nextPage > data.pagination.totalPages ||
            nextPage > 100000
        ) {
            return;
        }

        setLoading(true);
        setPage(nextPage);
    }

    //Xử lý xác nhận đơn
    async function handleConfirmOrder(orderId: string) {
        if (
            confirmingRef.current ||
            loading ||
            shop.status !== "active"
        ) {
            return;
        }

        const order = data?.orders.find((order) => order.id === orderId)

        if (!order || order.status !== "pending_confirm") {
            return;
        }

        confirmingRef.current = true;
        setConfirmingOrderId(orderId);
        setToast(null);
        try {
            const result = await confirmSellerOrder(orderId);

            if (!mountedRef.current) return;

            toastIdRef.current += 1;

            setToast({
                id: toastIdRef.current,
                message: result.message,
                kind: "success",
            });
        } catch (error) {
            if (!mountedRef.current) return;

            toastIdRef.current += 1;

            setToast({
                id: toastIdRef.current,
                message: getApiErrorMessage(
                    error,
                    "Chưa nhận được kết quả xác nhận. Đang tải lại danh sách.",
                ),
                kind: "error",
            });
        } finally {
            confirmingRef.current = false;

            if (mountedRef.current) {
                setConfirmingOrderId(null);

                //Tải lại kể cả khi lỗi setRetrycount để tải lại dữ liệu
                setLoading(true);
                setRetryCount((count) => count + 1);
            }
        }
    }

    ///Xử lý ấn nút chuẩn bị hàng
    function handleOpenPrepare(orderId: string) {
        if (
            confirmingRef.current ||
            loading ||
            preparingOrder !== null ||
            shop.status !== "active"
        ) {
            return;
        }

        const order = data?.orders.find((item) => item.id === orderId);

        if (
            !order ||
            order.status !== "to_ship" ||
            order.shipment !== null
        ) {
            return;
        }

        setToast(null);
        setPreparingOrder({
            id: order.id,
            orderCode: order.orderCode,
        });
    }

    //Đóng thẻ dialog chuẩn bị hàng
    function handleDismissPrepare() {
        setPreparingOrder(null);

        setLoading(true);
        setRetryCount((count) => count + 1);
    }

    //Xử lý thông báo khi chuẩn bị hàng
    function handlePrepared(message: string) {
        toastIdRef.current += 1;

        setToast({
            id: toastIdRef.current,
            message,
            kind: "success",
        });

        handleDismissPrepare();
    }


    return (
        <section className="seller-orders">
            <h1 className="seller-orders__title">Quản lý đơn hàng</h1>

            <div className="seller-orders__filter-panel">
                <div
                    className="seller-orders__filters"
                    role="group"
                    aria-label="Lọc đơn theo trạng thái"
                >
                    <button
                        type="button"
                        aria-pressed={status === "all"}
                        onClick={() => handleStatusChange("all")}
                        disabled={confirmingOrderId !== null}
                    >
                        Tất cả
                    </button>

                    {statuses.map((value) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={status === value}
                            onClick={() => handleStatusChange(value)}
                            disabled={confirmingOrderId !== null}
                        >
                            {statusLabels[value]}
                        </button>
                    ))}
                </div>
                {status === "to_ship" && (
                    <div
                        className="seller-orders__preparation"
                        role="group"
                        aria-label="Lọc theo tiến độ chuẩn bị hàng"
                    >
                        {preparationOptions.map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                aria-pressed={preparation === option.value}
                                disabled={confirmingOrderId !== null}
                                onClick={() =>
                                    handlePreparationChange(option.value)
                                }
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {loading ? (
                <p role="status">Đang tải đơn hàng...</p>
            ) : error ? (
                <div className="seller-panel">
                    <p role="alert">{error}</p>

                    <button
                        type="button"
                        onClick={() => {
                            setLoading(true);
                            setRetryCount((count) => count + 1);
                        }}
                    >
                        Thử lại
                    </button>
                </div>
            ) : data ? (
                <>
                    <p className="seller-orders__count">
                        {data.pagination.total} đơn hàng
                    </p>

                    {data.orders.length === 0 ? (
                        <div className="seller-panel">
                            <p>Không có đơn hàng trong trang này.</p>
                        </div>
                    ) : (
                        <div className="seller-orders__list">
                            {data.orders.map((order) => (
                                <SellerOrderCard
                                    key={order.id}
                                    order={order}
                                    statusLabel={statusLabels[order.status]}
                                    shopActive={shop.status === "active"}
                                    confirming={confirmingOrderId === order.id}
                                    actionsDisabled={confirmingOrderId !== null}
                                    onConfirm={handleConfirmOrder}
                                    onPrepare={handleOpenPrepare}
                                    onViewReturn={setViewingReturnOrderId}
                                />
                            ))}
                        </div>
                    )}

                    {data.pagination.totalPages > 0 && (
                        <nav
                            className="seller-orders__pagination"
                            aria-label="Phân trang đơn hàng"
                        >
                            <button
                                type="button"
                                disabled={confirmingOrderId !== null || page <= 1}
                                onClick={() => handlePageChange(page - 1)}
                            >
                                Trước
                            </button>

                            <span>
                                Trang {data.pagination.page}
                                {" / "}
                                {data.pagination.totalPages}
                            </span>

                            <button
                                type="button"
                                disabled={
                                    confirmingOrderId !== null ||
                                    page >= data.pagination.totalPages ||
                                    page >= 100000
                                }
                                onClick={() => handlePageChange(page + 1)}
                            >
                                Sau
                            </button>
                        </nav>
                    )}
                </>
            ) : null}
            {preparingOrder && (
                <PrepareOrderDialog
                    key={preparingOrder.id}
                    orderId={preparingOrder.id}
                    orderCode={preparingOrder.orderCode}
                    onDismiss={handleDismissPrepare}
                    onPrepared={handlePrepared}
                />
            )}

            {viewingReturnOrderId !== null && (
                <SellerReturnTrackingDialog
                    key={viewingReturnOrderId}
                    orderId={viewingReturnOrderId}
                    onClose={() => setViewingReturnOrderId(null)}
                />
            )}

            {toast && (
                <CartToast
                    key={toast.id}
                    message={toast.message}
                    kind={toast.kind}
                    onClose={closeToast}
                    duration={toast.kind === "error" ? 4000 : 2000}
                />
            )}
        </section>
    );
}
