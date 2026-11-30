import { useEffect, useState } from "react";
import type { OrderStatus } from "../types/checkout";
import type { GetSellerOrdersResponse, SellerOrdersQuery } from "../types/sellerOrder";
import { getApiErrorMessage } from "../lib/api";
import axios from "axios";
import { getSellerOrders } from "../api/sellerApi";
import { formatVnd } from "../lib/format";
import "./SellerOrderPage.css"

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

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
});

export default function SellerOrdersPage() {
    const [status, setStatus] = useState<OrderStatus | "all">("all");
    const [page, setPage] = useState(1);
    const [retryCount, setRetryCount] = useState(0);

    const [data, setData] = useState<GetSellerOrdersResponse | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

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
    }, [page, status, retryCount]);

    //Xử lý thay đổi lọc trạng thái đơn hàng
    function handleStatusChange(nextStatus: OrderStatus | "all") {
        if (nextStatus === status) return;

        setLoading(true);
        setStatus(nextStatus);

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

    return (
        <section className="seller-orders">
            <div className="seller-panel">
                <h1>Quản lý đơn hàng</h1>

                <div
                    className="seller-orders__filters"
                    role="group"
                    aria-label="Lọc đơn theo trạng thái"
                >
                    <button
                        type="button"
                        aria-pressed={status === "all"}
                        onClick={() => handleStatusChange("all")}
                    >
                        Tất cả
                    </button>

                    {statuses.map((value) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={status === value}
                            onClick={() => handleStatusChange(value)}
                        >
                            {statusLabels[value]}
                        </button>
                    ))}
                </div>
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
                                <article
                                    key={order.id}
                                    className="seller-panel seller-order"
                                >
                                    <header className="seller-order__header">
                                        <div>
                                            <h2>Đơn {order.orderCode}</h2>

                                            <p>
                                                Người nhận: {order.receiverName}
                                            </p>

                                            <time dateTime={order.createdAt}>
                                                {dateFormatter.format(
                                                    new Date(order.createdAt),
                                                )}
                                            </time>
                                        </div>

                                        <span className="seller-order__status">
                                            {statusLabels[order.status]}
                                        </span>
                                    </header>

                                    <ul className="seller-order__items">
                                        {order.items.map((item) => (
                                            <li
                                                key={item.id}
                                                className="seller-order__item"
                                            >
                                                {item.imageUrl ? (
                                                    <img
                                                        src={item.imageUrl}
                                                        alt={item.productName}
                                                        className="seller-order__image"
                                                    />
                                                ) : (
                                                    <div className="seller-order__placeholder">
                                                        Chưa có ảnh
                                                    </div>
                                                )}

                                                <div className="seller-order__info">
                                                    <h3>{item.productName}</h3>

                                                    {item.modelName && (
                                                        <p>
                                                            Phân loại: {item.modelName}
                                                        </p>
                                                    )}

                                                    {item.sku && (
                                                        <p>SKU: {item.sku}</p>
                                                    )}

                                                    <p>
                                                        {formatVnd(item.unitPrice)}
                                                        {" × "}
                                                        {item.quantity}
                                                    </p>
                                                </div>

                                                <strong>
                                                    {formatVnd(item.lineTotal)}
                                                </strong>
                                            </li>
                                        ))}
                                    </ul>

                                    <footer className="seller-order__footer">
                                        <span>Tổng thanh toán</span>

                                        <strong>
                                            {formatVnd(order.totalAmount)}
                                        </strong>
                                    </footer>
                                </article>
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
                                disabled={page <= 1}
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
        </section>
    );
}