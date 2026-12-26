import { getApiErrorMessage } from "../../lib/api";
import axios from "axios";
import { getPendingShipments, getShippingShipments, getSimulatedReturnShipments, pickupSimulatedShipment, updateSimulatedReturnShipment } from "../../api/simulatedShippingApi";
import { useEffect, useRef, useState } from "react";
import { FiRefreshCw } from "react-icons/fi";
import type { GetPendingShipmentsResponse, GetShippingShipmentsResponse, GetSimulatedReturnShipmentsResponse, ReturnTransportPhase, ShippingShipment, SimulatedReturnShipment } from "../../types/simulatedShipping";
import PendingShipmentCard from "../../components/admin/PendingShipmentCard";
import ShippingShipmentCard from "../../components/admin/ShippingShipmentCard";
import ReturnShipmentCard from "../../components/admin/ReturnShipmentCard";
import "./SimulatedShippingPage.css";
import DeliveryProofDialog from "../../components/admin/DeliveryProofDialog";

type ShipmentTab = "pending" | "shipping" | "return";

const RETURN_PHASE_TABS: { value: ReturnTransportPhase; label: string }[] = [
    { value: "pickup", label: "Chờ nhận từ người trả" },
    { value: "warehouse", label: "Chờ kho nhận" },
    { value: "delivery", label: "Chờ giao lại" },
];

type ShipmentListData =
    | (GetPendingShipmentsResponse & { kind: "pending" })
    | (GetShippingShipmentsResponse & { kind: "shipping" })
    | (GetSimulatedReturnShipmentsResponse & { kind: "return" });

export default function SimulatedShippingPage() {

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
    const canGoNext = data?.kind === "return"
        ? data.pagination.hasNextPage
        : data !== null && page < data.pagination.totalPages && page < 100000;

    const [returnPhase, setReturnPhase] = useState<ReturnTransportPhase>("pickup");

    useEffect(() => {
        const controller = new AbortController();

        async function loadShipments() {
            setLoading(true);
            setError(null);
            setData(null);

            try {
                const query = { page, limit: 20 };
                let result: ShipmentListData;
                if (tab === "pending") {
                    result = { ...(await getPendingShipments(query, controller.signal)), kind: "pending" };
                } else if (tab === "shipping") {
                    result = { ...(await getShippingShipments(query, controller.signal)), kind: "shipping" };
                } else {
                    result = { ...(await getSimulatedReturnShipments(page, returnPhase, controller.signal)), kind: "return" };
                }

                if (controller.signal.aborted) return;

                // Khi thao tác làm rỗng trang cuối, quay về trang trước.
                const lastPage = result.kind === "return"
                    ? result.shipments.length === 0 ? Math.max(1, page - 1) : page
                    : Math.max(1, Math.min(100000, result.pagination.totalPages));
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
    }, [page, reloadCount, tab, returnPhase]);

    function handleReturnPhaseChange(nextPhase: ReturnTransportPhase) {
        if (nextPhase === returnPhase || receivingRef.current || deliveryTarget !== null) {
            return;
        }

        setReturnPhase(nextPhase);
        setPage(1);
        setLoading(true);
        setData(null);
        setError(null);
        setActionNotice(null);
    }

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
            (nextPage > page && !canGoNext)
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

    async function handleReturnAction(shipment: SimulatedReturnShipment) {
        if (tab !== "return" || loading || receivingRef.current || deliveryTarget !== null) return;

        receivingRef.current = true;
        setReceivingShipmentId(shipment.orderId);
        setActionNotice(null);

        try {
            await updateSimulatedReturnShipment(shipment.orderId, shipment.action);
            if (!mountedRef.current) return;
            setActionNotice({ kind: "success", message: "Đã cập nhật vận đơn trả hàng." });
        } catch (error) {
            if (!mountedRef.current) return;
            setActionNotice({
                kind: "error",
                message: getApiErrorMessage(error, "Không thể cập nhật vận đơn trả hàng."),
            });
        } finally {
            receivingRef.current = false;
            if (mountedRef.current) {
                setReceivingShipmentId(null);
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
        <>
            <section className="simulated-shipping-content" aria-labelledby="simulated-shipping-title">
                <h1 id="simulated-shipping-title">
                    Giả lập đơn vị vận chuyển
                </h1>

                <p className="simulated-shipping-description">
                    Quản lý vận đơn giao hàng và trả hàng.
                </p>
                <div className="simulated-shipping-toolbar">
                    <div className="simulated-shipping-tabs" role="group" aria-label="Nhóm vận đơn">
                        <button
                            type="button"
                            aria-pressed={tab === "pending"}
                            disabled={actionsLocked}
                            onClick={() => handleTabChange("pending")}
                        >
                            Chờ nhận hàng{data?.kind === "pending" && ` (${data.pagination.total})`}
                        </button>
                        <button
                            type="button"
                            aria-pressed={tab === "shipping"}
                            disabled={actionsLocked}
                            onClick={() => handleTabChange("shipping")}
                        >
                            Đang giao{data?.kind === "shipping" && ` (${data.pagination.total})`}
                        </button>
                        <button
                            type="button"
                            aria-pressed={tab === "return"}
                            disabled={actionsLocked}
                            onClick={() => handleTabChange("return")}
                        >
                            Hoàn trả
                        </button>
                    </div>
                    <button
                        type="button"
                        className="simulated-shipping-reload"
                        onClick={handleReload}
                        disabled={loading || actionsLocked}
                    >
                        <FiRefreshCw aria-hidden="true" />
                        Tải lại
                    </button>
                </div>

                {tab === "return" && (
                    <div
                        className="simulated-shipping-tabs simulated-shipping-return-phases"
                        role="group"
                        aria-label="Giai đoạn xử lý hàng trả"
                    >
                        {RETURN_PHASE_TABS.map(({ value, label }) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={returnPhase === value}
                                disabled={actionsLocked}
                                onClick={() => handleReturnPhaseChange(value)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                )}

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
                        {data.shipments.length === 0 ? (
                            <p className="simulated-shipping-message">
                                {data.kind === "pending"
                                    ? "Hiện không có vận đơn nào đang chờ nhận hàng."
                                    : data.kind === "shipping"
                                        ? "Hiện không có vận đơn nào đang giao."
                                        : "Hiện không có vận đơn trả hàng cần xử lý."}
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
                                    )) : data.kind === "shipping" ? data.shipments.map((shipment) => (
                                        <li key={shipment.id}>
                                            <ShippingShipmentCard
                                                shipment={shipment}
                                                actionsDisabled={loading || actionsLocked}
                                                onDeliver={handleOpenDelivery}
                                            />
                                        </li>
                                    )) : data.shipments.map((shipment) => (
                                        <li key={shipment.orderId}>
                                            <ReturnShipmentCard
                                                shipment={shipment}
                                                busy={receivingShipmentId === shipment.orderId}
                                                disabled={loading || actionsLocked}
                                                onAction={handleReturnAction}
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
                                        Trang {data.pagination.page}
                                        {data.kind !== "return" && ` / ${data.pagination.totalPages}`}
                                    </span>

                                    <button
                                        type="button"
                                        disabled={
                                            loading ||
                                            actionsLocked ||
                                            !canGoNext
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
        </>
    );
}
