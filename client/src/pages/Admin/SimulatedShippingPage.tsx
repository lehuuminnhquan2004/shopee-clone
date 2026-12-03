import { Link } from "react-router";
import { useAuth } from "../../auth/AuthContext";
import { getApiErrorMessage } from "../../lib/api";
import axios from "axios";
import { getPendingShipments, pickupSimulatedShipment } from "../../api/simulatedShippingApi";
import { useEffect, useRef, useState } from "react";
import type { GetPendingShipmentsResponse } from "../../types/simulatedShipping";
import "./SimulatedShippingPage.css";

export default function SimulatedShippingPage() {
    const { session } = useAuth();

    const [page, setPage] = useState(1);
    const [reloadCount, setReloadCount] = useState(0);
    const [data, setData] = useState<GetPendingShipmentsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    //Xử lý lấy hàng từ dvvc
    const [receivingShipmentId, setReceivingShipmentId] = useState<string | null>(null);

    const [pickupNotice, setPickupNotice] = useState<{
        kind: "success" | "error";
        message: string;
    } | null>(null);

    const receivingRef = useRef(false);
    const mountedRef = useRef(false);

    useEffect(() => {
        mountedRef.current = true;

        return () => {
            mountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        const controller = new AbortController();

        async function loadShipments() {
            setLoading(true);
            setError(null);
            setData(null);

            try {
                const result = await getPendingShipments(
                    { page, limit: 20 },
                    controller.signal,
                );

                if (controller.signal.aborted) return;

                // Người khác có thể đã nhận hàng, khiến số trang giảm.
                const lastPage = Math.max(
                    1,
                    Math.min(100000, result.pagination.totalPages),
                );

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
                        "Không thể tải danh sách vận đơn.",
                    ),
                );
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        void loadShipments();

        return () => controller.abort();
    }, [page, reloadCount]);

    function handleReload() {
        if (loading || receivingRef.current) return;

        setLoading(true);
        setReloadCount((count) => count + 1);
    }

    function handlePageChange(nextPage: number) {
        if (
            loading ||
            receivingRef.current ||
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

    //Xử lý dơn vị vs lấy hàng
    async function handlePickup(shipmentId: string) {
        if (loading || receivingRef.current) return;

        receivingRef.current = true;
        setReceivingShipmentId(shipmentId);
        setPickupNotice(null);

        try {
            const result = await pickupSimulatedShipment(shipmentId);

            if (!mountedRef.current) return;

            setPickupNotice({
                kind: "success",
                message: result.message,
            });
        } catch (error) {
            if (!mountedRef.current) return;

            setPickupNotice({
                kind: "error",
                message: getApiErrorMessage(
                    error,
                    "Chưa thể xác định kết quả nhận hàng. " +
                    "Hãy kiểm tra danh sách sau khi tải lại.",
                ),
            });
        } finally {
            receivingRef.current = false;

            if (mountedRef.current) {
                setReceivingShipmentId(null);

                // Tải lại cả khi request lỗi: server có thể đã xử lý
                // nhưng client chưa nhận được response.
                setLoading(true);
                setReloadCount((count) => count + 1);
            }
        }
    }

    return (
        <div className="simulated-shipping-page">
            <header className="simulated-shipping-header">
                <Link to="/">Về trang chủ</Link>
                <p>Quản trị viên: {session?.user.username}</p>
            </header>

            <section className="simulated-shipping-content" aria-labelledby="simulated-shipping-title">
                <h1 id="simulated-shipping-title">
                    Giả lập đơn vị vận chuyển
                </h1>

                <p className="simulated-shipping-description">
                    Quản lý vận đơn đang chờ bàn giao và xác nhận
                    đơn vị vận chuyển đã nhận hàng.
                </p>
                <div className="simulated-shipping-toolbar">
                    <button
                        type="button"
                        onClick={handleReload}
                        disabled={loading || receivingShipmentId !== null}
                    >
                        Tải lại danh sách
                    </button>
                </div>

                {pickupNotice && (
                    <p
                        className={
                            "simulated-shipping-notice " +
                            (pickupNotice.kind === "error"
                                ? "simulated-shipping-notice--error"
                                : "simulated-shipping-notice--success")
                        }
                        role={pickupNotice.kind === "error" ? "alert" : "status"}
                    >
                        {pickupNotice.message}
                    </p>
                )}

                {loading ? (
                    <p className="simulated-shipping-message" role="status">Đang tải vận đơn...</p>
                ) : error ? (
                    <p className="simulated-shipping-message simulated-shipping-message--error" role="alert">{error}</p>
                ) : data ? (
                    <>
                        <p className="simulated-shipping-count">
                            Có <strong>{data.pagination.total}</strong> vận đơn
                            chờ nhận hàng.
                        </p>

                        {data.shipments.length === 0 ? (
                            <p className="simulated-shipping-message">Hiện không có vận đơn nào đang chờ nhận hàng.</p>
                        ) : (
                            <>
                                <ul className="simulated-shipping-list">
                                    {data.shipments.map((shipment) => (
                                        <li key={shipment.id}>
                                            <article className="simulated-shipping-card">
                                                <h2>{shipment.trackingCode}</h2>

                                                <dl>
                                                    <dt>Mã đơn hàng</dt>
                                                    <dd>{shipment.order.orderCode}</dd>

                                                    <dt>Shop</dt>
                                                    <dd>{shipment.order.shop.name}</dd>

                                                    <dt>Cách bàn giao</dt>
                                                    <dd>
                                                        {shipment.handoverMethod === "pickup"
                                                            ? "Đến lấy tại shop"
                                                            : "Shop gửi tại bưu cục"}
                                                    </dd>

                                                    <dt>Thời gian chuẩn bị xong</dt>
                                                    <dd>
                                                        <time dateTime={shipment.createdAt}>
                                                            {new Date(
                                                                shipment.createdAt,
                                                            ).toLocaleString("vi-VN")}
                                                        </time>
                                                    </dd>

                                                    {shipment.handoverMethod === "pickup" && (
                                                        <>
                                                            <dt>Người bàn giao</dt>
                                                            <dd>
                                                                {shipment.pickupContactName ??
                                                                    "Chưa có thông tin"}
                                                            </dd>

                                                            <dt>Số điện thoại</dt>
                                                            <dd>
                                                                {shipment.pickupContactPhone ??
                                                                    "Chưa có thông tin"}
                                                            </dd>

                                                            <dt>Địa chỉ lấy hàng</dt>
                                                            <dd>
                                                                {shipment.pickupAddress ??
                                                                    "Chưa có thông tin"}
                                                            </dd>
                                                        </>
                                                    )}
                                                </dl>
                                                <div className="simulated-shipping-card__actions">
                                                    <button
                                                        type="button"
                                                        className="simulated-shipping-card__pickup"
                                                        disabled={loading || receivingShipmentId !== null}
                                                        onClick={() => void handlePickup(shipment.id)}
                                                        aria-label={`Xác nhận đã nhận hàng cho vận đơn ${shipment.trackingCode}`}
                                                    >
                                                        {receivingShipmentId === shipment.id
                                                            ? "Đang xác nhận..."
                                                            : "Đã nhận hàng"}
                                                    </button>
                                                </div>
                                            </article>
                                        </li>
                                    ))}
                                </ul>

                                <nav className="simulated-shipping-pagination" aria-label="Phân trang vận đơn">
                                    <button
                                        type="button"
                                        disabled={
                                            loading ||
                                            receivingShipmentId !== null ||
                                            page <= 1
                                        }
                                        onClick={() => handlePageChange(page - 1)}
                                    >
                                        Trang trước
                                    </button>

                                    <span>
                                        {" "}
                                        Trang {data.pagination.page} /{" "}
                                        {data.pagination.totalPages}
                                        {" "}
                                    </span>

                                    <button
                                        type="button"
                                        disabled={
                                            loading ||
                                            receivingShipmentId !== null ||
                                            page >= data.pagination.totalPages ||
                                            page >= 100000
                                        }
                                        onClick={() => handlePageChange(page + 1)}
                                    >
                                        Trang sau
                                    </button>
                                </nav>
                            </>
                        )}
                    </>
                ) : null}
            </section>
        </div>
    );
}
