import { useEffect, useRef, useState } from "react";
import { getPendingProducts, reviewProduct } from "../../api/adminProductReviewApi";
import type { PendingProduct } from "../../api/adminProductReviewApi";
import { getApiErrorMessage } from "../../lib/api";
import { formatVnd } from "../../lib/format";
import './AdminProductReviewPage.css'

export default function AdminProductReviewPage() {
    const [products, setProducts] = useState<PendingProduct[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [busyId, setBusyId] = useState<string | null>(null);
    const busyRef = useRef(false);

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
        } catch (err) {
            setActionError(getApiErrorMessage(err, "Không thể cập nhật sản phẩm."));
        } finally {
            // Tải lại cả khi có xung đột để thấy kết quả từ admin khác.
            reload();
            busyRef.current = false;
            setBusyId(null);
        }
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
                    <article key={product.id} className="admin-product-review__card">
                        <h2>{product.name}</h2>
                        <p className="admin-product-review__meta">{product.shopName} · {product.categoryName}</p>
                        {product.description && (
                            <p className="admin-product-review__description">{product.description}</p>
                        )}

                        <p className="admin-product-review__price">
                            {formatVnd(product.minPrice)}
                            {product.minPrice !== product.maxPrice &&
                                ` – ${formatVnd(product.maxPrice)}`}
                        </p>

                        {product.images.length > 0 && (
                            <div className="admin-product-review__gallery">
                                {product.images.map((image, index) => (
                                    <img
                                        key={image.id}
                                        src={image.url}
                                        alt={`${product.name}, ảnh ${index + 1}`}
                                        loading="lazy"
                                    />
                                ))}
                            </div>
                        )}
                        {product.optionImages.length > 0 && (
                            <section className="admin-product-review__variants">
                                <h3>Ảnh phân loại</h3>

                                <div className="admin-product-review__gallery">
                                    {product.optionImages.map((image) => (
                                        <figure key={image.id}>
                                            <img src={image.url} alt="" loading="lazy" />
                                            <figcaption>
                                                {image.tierName}: {image.optionName}
                                            </figcaption>
                                        </figure>
                                    ))}
                                </div>
                            </section>
                        )}

                        <div className="admin-product-review__actions">
                            <button
                                className="admin-product-review__approve"
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => void handleReview(product.id, "approve")}
                            >
                                Duyệt đăng bán
                            </button>
                            <button
                                className="admin-product-review__reject"
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => void handleReview(product.id, "reject")}
                            >
                                Từ chối
                            </button>
                            {busyId === product.id && <p role="status">Đang xử lý…</p>}
                        </div>
                    </article>
                ))
            )}
        </section>
    );
}
