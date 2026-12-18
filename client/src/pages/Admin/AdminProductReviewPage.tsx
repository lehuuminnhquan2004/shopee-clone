import { useEffect, useRef, useState } from "react";
import { getPendingProducts, reviewProduct } from "../../api/adminProductReviewApi";
import type { PendingProduct } from "../../api/adminProductReviewApi";
import { getApiErrorMessage } from "../../lib/api";
import { formatVnd } from "../../lib/format";
import './AdminProductReviewPage.css'
import AdminProductReviewCardDetail from "../../components/admin/AdminProductReviewCardDetail";

type ReviewDialogProps = {
    product: PendingProduct;
    busyId: string | null;
    error: string | null;
    onClose: () => void;
    onReview: (id: string, action: "approve" | "reject") => Promise<void>;
};

export default function AdminProductReviewPage() {
    const [products, setProducts] = useState<PendingProduct[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [busyId, setBusyId] = useState<string | null>(null);
    const busyRef = useRef(false);

    const [selectedId, setSelectedId] = useState<string | null>(null);
    const selectedProduct = products?.find((product) => product.id === selectedId);

    function reload() {
        setLoadError(null);
        setProducts(null);
        setReloadKey((key) => key + 1);
    }

    useEffect(() => {
        const controller = new AbortController();

        getPendingProducts(controller.signal)
            .then((data) => {
                if (!controller.signal.aborted) setProducts(data);
            })
            .catch((err: unknown) => {
                if (!controller.signal.aborted) {
                    setLoadError(getApiErrorMessage(err, "Không thể tải hàng chờ duyệt."));
                }
            });

        return () => controller.abort();
    }, [reloadKey]);

    async function handleReview(id: string, action: "approve" | "reject") {
        if (busyRef.current) return;

        busyRef.current = true;
        setBusyId(id);
        setActionError(null);

        try {
            await reviewProduct(id, action);
            setSelectedId(null);
            reload();
        } catch (err) {
            setActionError(getApiErrorMessage(err, "Không thể cập nhật sản phẩm."));
        } finally {
            // Tải lại cả khi có xung đột để thấy kết quả từ admin khác.
            busyRef.current = false;
            setBusyId(null);
        }
    }

    //Mở dialog xem chi tiết sản phẩm
    function ReviewDialog({
        product,
        busyId,
        error,
        onClose,
        onReview,
    }: ReviewDialogProps) {
        const dialogRef = useRef<HTMLDialogElement>(null);

        useEffect(() => {
            const dialog = dialogRef.current;
            if (!dialog) return;

            dialog.showModal();

            return () => {
                if (dialog.open) dialog.close();
            };
        }, []);

        return (
            <dialog
                ref={dialogRef}
                className="admin-product-review__dialog"
                aria-label={`Chi tiết ${product.name}`}
                onCancel={(event) => {
                    event.preventDefault();
                    if (busyId === null) onClose();
                }}
            >
                <div className="admin-product-review__dialog-header">
                    <button
                        type="button"
                        autoFocus
                        disabled={busyId !== null}
                        onClick={onClose}
                    >
                        Đóng
                    </button>
                </div>

                {error && <p role="alert">{error}</p>}

                <div className="admin-product-review__dialog-body">
                    {error && <p role="alert">{error}</p>}

                    <AdminProductReviewCardDetail
                        product={product}
                        busyId={busyId}
                        onReview={onReview}
                    />
                </div>
            </dialog>
        );
    }

    return (
        <section className="admin-product-review">
            <h1>Duyệt sản phẩm</h1>
            {actionError && <p role="alert">{actionError}</p>}

            {loadError ? (
                <>
                    <p role="alert">{loadError}</p>
                    <button type="button" onClick={reload}>Thử lại</button>
                </>
            ) : products === null ? (
                <p role="status">Đang tải sản phẩm chờ duyệt…</p>
            ) : products.length === 0 ? (
                <p>Chưa có sản phẩm chờ duyệt.</p>
            ) : (
                products.map((product) => (
                    <article
                        key={product.id}
                        className="admin-product-review__card admin-product-review__summary"
                    >
                        {product.images[0] && (
                            <img
                                className="admin-product-review__thumbnail"
                                src={product.images[0].url}
                                alt=""
                                loading="lazy"
                            />
                        )}

                        <div>
                            <h2>{product.name}</h2>
                            <p className="admin-product-review__meta">
                                {product.shopName} · {product.categoryName}
                            </p>
                            <p className="admin-product-review__price">
                                {formatVnd(product.minPrice)}
                                {product.minPrice !== product.maxPrice &&
                                    ` – ${formatVnd(product.maxPrice)}`}
                            </p>
                        </div>

                        <button
                            type="button"
                            aria-haspopup="dialog"
                            onClick={() => {
                                setActionError(null);
                                setSelectedId(product.id);
                            }}
                        >
                            Xem chi tiết
                        </button>
                    </article>
                ))
            )}
            {selectedProduct && (
                <ReviewDialog
                    key={selectedProduct.id}
                    product={selectedProduct}
                    busyId={busyId}
                    error={actionError}
                    onClose={() => setSelectedId(null)}
                    onReview={handleReview}
                />
            )}
        </section>
    );
}
