import { useEffect, useRef, useState } from "react";
import { getBuyerOrders } from "../../../api/buyerOrderApi";
import type {
    BuyerOrdersResponse,
} from "../../../types/buyerOrder";
import "./PurchasePage.css";
import BuyerOrderCard from "../../purchase/BuyerOrderCard";

type LoadResult =
    | { page: number; data: BuyerOrdersResponse }
    | { page: number; error: string };

export default function PurchasePage() {
    const [page, setPage] = useState(1);
    const [result, setResult] = useState<LoadResult | null>(null);

    const [reloadKey, setReloadKey] = useState(0);
    const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const busyRef = useRef(false);

    useEffect(() => {
        const controller = new AbortController();

        getBuyerOrders(page, controller.signal)
            .then((data) => {
                if (!controller.signal.aborted) {
                    setResult({ page, data });
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setResult({
                        page,
                        error: "Không thể tải đơn mua. Vui lòng thử lại.",
                    });
                }
            });

        return () => controller.abort();
    }, [page, reloadKey]);

    const currentResult = result?.page === page ? result : null;

    return (
        <section className="purchase-page">
            <h1 className="purchase-page__title">Đơn mua</h1>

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
                            busy={busyOrderId !== null}
                            confirming={busyOrderId === order.id}
                            onConfirmReceived={()=>setReloadKey(0)}
                            onBuyAgain={()=>setReloadKey(0)}
                        />
                    ))}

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
                </>
            )}
        </section>
    );
}
