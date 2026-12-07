import { Link } from "react-router";
import { useAuth } from "../../auth/AuthContext";
import { getApiErrorMessage } from "../../lib/api";
import axios from "axios";
import { getPendingShipments, getShippingShipments, pickupSimulatedShipment } from "../../api/simulatedShippingApi";
import { useEffect, useRef, useState } from "react";
import type { GetPendingShipmentsResponse, GetShippingShipmentsResponse, ShippingShipment } from "../../types/simulatedShipping";
import PendingShipmentCard from "../../components/admin/PendingShipmentCard";
import ShippingShipmentCard from "../../components/admin/ShippingShipmentCard";
import "./SimulatedShippingPage.css";
import DeliveryProofDialog from "../../components/admin/DeliveryProofDialog";

type ShipmentTab = "pending" | "shipping";

type ShipmentListData =
    | (GetPendingShipmentsResponse & { kind: "pending" })
    | (GetShippingShipmentsResponse & { kind: "shipping" });

export default function SimulatedShippingPage() {
    const { session } = useAuth();

    const [tab, setTab] = useState<ShipmentTab>("pending");
    const [page, setPage] = useState(1);
    const [reloadCount, setReloadCount] = useState(0);
    const [data, setData] = useState<ShipmentListData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    //Xử lý lấy hàng từ dvvc
    const [receivingShipmentId, setReceivingShipmentId] = useState<string | null>(null);

    const [actionNotice, setActionNotice] = useState<{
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

    const [deliveryTarget, setDeliveryTarget] = useState<Pick<ShippingShipment, "id" | "trackingCode"> | null>(null);

    const actionsLocked = receivingShipmentId !== null || deliveryTarget !== null;

    useEffect(() => {
        const controller = new AbortController();

        async function loadShipments() {
            setLoading(true);
            setError(null);
            setData(null);

            try {
                const query = { page, limit: 20 };
                const result: ShipmentListData = tab === "pending"
                    ? {
                        ...(await getPendingShipments(query, controller.signal)),
                        kind: "pending",
                    }
                    : {
                        ...(await getShippingShipments(query, controller.signal)),
                        kind: "shipping",
                    };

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
    }, [page, reloadCount, tab]);

    function handleTabChange(nextTab: ShipmentTab) {
        if (nextTab === tab
            || receivingRef.current
            || deliveryTarget !== null
        ) return;

        setLoading(true);
        setError(null);
        setData(null);
        setActionNotice(null);
        setPage(1);
        setTab(nextTab);
    }

    function handleReload() {
        if (loading ||
            receivingRef.current ||
            deliveryTarget !== null
        ) return;

        setLoading(true);
        setReloadCount((count) => count + 1);
    }

    function handlePageChange(nextPage: number) {
        if (
            loading ||
            receivingRef.current ||
            deliveryTarget !== null ||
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
        if (
            tab !== "pending" ||
            loading ||
            receivingRef.current ||
            deliveryTarget !== null
        ) return;

        receivingRef.current = true;
        setReceivingShipmentId(shipmentId);
        setActionNotice(null);

        try {
            const result = await pickupSimulatedShipment(shipmentId);

            if (!mountedRef.current) return;

            setActionNotice({
                kind: "success",
                message: result.message,
            });
        } catch (error) {
            if (!mountedRef.current) return;

            setActionNotice({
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

    function handleOpenDelivery(shipment: ShippingShipment) {
        if (
            tab !== "shipping" ||
            loading ||
            receivingRef.current ||
            deliveryTarget !== null
        ) {
            return;
        }

        setActionNotice(null);

        setDeliveryTarget({
            id: shipment.id,
            trackingCode: shipment.trackingCode,
        });
    }

    function handleDismissDelivery() {
        setDeliveryTarget(null);

        // Request trước đó có thể đã thành công nhưng client bị timeout.
        setLoading(true);
        setReloadCount((count) => count + 1);
    }

    function handleDelivered(message: string) {
        setActionNotice({
            kind: "success",
            message,
        });

        setDeliveryTarget(null);
        setLoading(true);
        setReloadCount((count) => count + 1);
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
                    Quản lý vận đơn chờ nhận hàng và đang giao đến người nhận.
                </p>
                <div className="simulated-shipping-tabs" role="group" aria-label="Nhóm vận đơn">
                    <button
                        type="button"
                        aria-pressed={tab === "pending"}
                        disabled={actionsLocked}
                        onClick={() => handleTabChange("pending")}
                    >
                        Chờ nhận hàng
                    </button>
                    <button
                        type="button"
                        aria-pressed={tab === "shipping"}
                        disabled={actionsLocked}
                        onClick={() => handleTabChange("shipping")}
                    >
                        Đang giao
                    </button>
                </div>
                <div className="simulated-shipping-toolbar">
                    <button
                        type="button"
                        onClick={handleReload}
                        disabled={loading || actionsLocked}
                    >
                        Tải lại danh sách
                    </button>
                </div>

                {actionNotice && (
                    <p
                        className={
                            "simulated-shipping-notice " +
                            (actionNotice.kind === "error"
                                ? "simulated-shipping-notice--error"
                                : "simulated-shipping-notice--success")
                        }
                        role={actionNotice.kind === "error" ? "alert" : "status"}
                    >
                        {actionNotice.message}
                    </p>
                )}

                {loading ? (
                    <p className="simulated-shipping-message" role="status">Đang tải vận đơn...</p>
                ) : error ? (
                    <p className="simulated-shipping-message simulated-shipping-message--error" role="alert">{error}</p>
                ) : data ? (
                    <>
                        <p className="simulated-shipping-count">
                            Có <strong>{data.pagination.total}</strong>{" "}
                            vận đơn {data.kind === "pending" ? "chờ nhận hàng" : "đang giao"}.
                        </p>

                        {data.shipments.length === 0 ? (
                            <p className="simulated-shipping-message">
                                {data.kind === "pending"
                                    ? "Hiện không có vận đơn nào đang chờ nhận hàng."
                                    : "Hiện không có vận đơn nào đang giao."}
                            </p>
                        ) : (
                            <>
                                <ul className="simulated-shipping-list">
                                    {data.kind === "pending" ? data.shipments.map((shipment) => (
                                        <li key={shipment.id}>
                                            <PendingShipmentCard
                                                shipment={shipment}
                                                receiving={receivingShipmentId === shipment.id}
                                                actionsDisabled={loading || actionsLocked}
                                                onPickup={handlePickup}
                                            />
                                        </li>
                                    )) : data.shipments.map((shipment) => (
                                        <li key={shipment.id}>
                                            <ShippingShipmentCard
                                                shipment={shipment}
                                                actionsDisabled={loading || actionsLocked}
                                                onDeliver={handleOpenDelivery}
                                            />
                                        </li>
                                    ))}
                                </ul>

                                <nav className="simulated-shipping-pagination" aria-label="Phân trang vận đơn">
                                    <button
                                        type="button"
                                        disabled={
                                            loading ||
                                            actionsLocked ||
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
                                            actionsLocked ||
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
            {deliveryTarget && (
                <DeliveryProofDialog
                    key={deliveryTarget.id}
                    shipmentId={deliveryTarget.id}
                    trackingCode={deliveryTarget.trackingCode}
                    onDismiss={handleDismissDelivery}
                    onDelivered={handleDelivered}
                />
            )}
        </div>
    );
}
