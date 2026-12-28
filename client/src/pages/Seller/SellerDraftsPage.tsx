import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { deleteSellerDraft, getSellerDrafts, submitProductForReview } from "../../api/sellerProductApi";
import type { SellerDraftPage } from "../../api/sellerProductApi";
import { getApiErrorMessage } from "../../lib/api";
import { formatVnd } from "../../lib/format";
import "./SellerDraftsPage.css";
import type { SellerDraftSummary } from "../../types/sellerProduct";

export default function SellerDraftsPage() {
    const location = useLocation();
    const initialMessage: unknown = location.state?.message;
    const [notice, setNotice] = useState(typeof initialMessage === "string" ? initialMessage : "");
    const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
    const [page, setPage] = useState<SellerDraftPage | null>(null);
    const [reload, setReload] = useState(0);
    const [loadError, setLoadError] = useState("");
    const [actionError, setActionError] = useState("");
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const before = history.at(-1);

    useEffect(() => {
        const controller = new AbortController();
        getSellerDrafts(before, controller.signal)
            .then((data) => {
                if (!controller.signal.aborted) setPage(data);
            })
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    setLoadError(getApiErrorMessage(error, "Không thể tải danh sách bản nháp."));
                }
            });

        return () => controller.abort();
    }, [before, reload]);

    function refresh() {
        setLoadError("");
        setPage(null);
        setReload((key) => key + 1);
    }

    async function handleAction(product: SellerDraftSummary, action: "submit" | "delete") {
        if (busyRef.current) return;

        const confirmText = action === "submit"
            ? `Gửi “${product.name}” cho admin duyệt?`
            : `Xóa bản nháp “${product.name}”?`;
        if (!window.confirm(confirmText)) return;

        busyRef.current = true;
        setBusy(true);
        setNotice("");
        setActionError("");
        try {
            if (action === "submit") {
                await submitProductForReview(product.id);
                setNotice("Đã gửi sản phẩm cho admin duyệt.");
            } else {
                await deleteSellerDraft(product.id);
                setNotice("Đã xóa bản nháp.");
            }
        } catch (error) {
            setActionError(getApiErrorMessage(error, "Không thể cập nhật bản nháp."));
        } finally {
            // Tải lại để phản ánh cả thay đổi từ tab khác.
            refresh();
            busyRef.current = false;
            setBusy(false);
        }
    }

    return (
        <section className="seller-panel seller-drafts">
            <header className="seller-drafts__header">
                <h1>Bản nháp sản phẩm</h1>
                <Link to="/seller/products/new">Thêm sản phẩm</Link>
            </header>
            {notice && <p role="status">{notice}</p>}
            {actionError && <p role="alert">{actionError}</p>}
            {loadError ? (
                <div>
                    <p role="alert">{loadError}</p>
                    <button type="button" onClick={refresh}>Thử lại</button>
                </div>
            ) : !page ? (
                <p role="status">Đang tải bản nháp…</p>
            ) : (
                <>
                    {page.items.length === 0 && <p>Không có bản nháp trên trang này.</p>}
                    <ul className="seller-drafts__list">
                        {page.items.map((product) => (
                            <li key={product.id} className="seller-drafts__item">
                                {product.imageUrl && <img src={product.imageUrl} alt="" loading="lazy" />}
                                <div>
                                    <h2>{product.name}</h2>
                                    <p>{product.status === "rejected" ? "Bị từ chối" : "Bản nháp"}</p>
                                    <p>
                                        {formatVnd(product.minPrice)}
                                        {product.minPrice !== product.maxPrice && ` – ${formatVnd(product.maxPrice)}`}
                                    </p>
                                </div>
                                <div className="seller-drafts__actions">
                                    {busy ? <span>Sửa</span> : (
                                        <Link to={`/seller/products/drafts/${encodeURIComponent(product.id)}/edit`}>Sửa</Link>
                                    )}
                                    <button type="button" disabled={busy} onClick={() => void handleAction(product, "delete")}>
                                        Xóa
                                    </button>
                                    <button type="button" disabled={busy} onClick={() => void handleAction(product, "submit")}>
                                        Gửi duyệt
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                    {(history.length > 1 || page.nextBefore) && (
                        <nav className="seller-drafts__actions" aria-label="Phân trang bản nháp">
                            <button
                                type="button"
                                disabled={busy || history.length === 1}
                                onClick={() => {
                                    setPage(null);
                                    setHistory((current) => current.slice(0, -1));
                                }}
                            >
                                Trang trước
                            </button>
                            <button
                                type="button"
                                disabled={busy || !page.nextBefore}
                                onClick={() => {
                                    if (!page.nextBefore) return;
                                    setPage(null);
                                    setHistory((current) => [...current, page.nextBefore ?? undefined]);
                                }}
                            >
                                Trang sau
                            </button>
                        </nav>
                    )}
                </>
            )}
        </section>
    );
}
