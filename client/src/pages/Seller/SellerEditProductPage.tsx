import { useEffect, useState } from "react";
import { Link, useLocation, useOutletContext, useParams } from "react-router";
import {
    getSellerProductDetail,
    getSellerProductRevision,
} from "../../api/sellerProductApi";
import { getApiErrorMessage } from "../../lib/api";
import type {
    SellerProductDetail,
    SellerProductRevision,
    SellerProductRevisionStatus,
} from "../../types/sellerProduct";
import type { SellerShop } from "../../types/shop";
import SellerProductRevisionForm from "../../components/seller/SellerProductRevisionForm";

type LoadResult = {
    productId: string;
    attempt: number;
} & (
        | { product: SellerProductDetail; revision: SellerProductRevision | null }
        | { error: string }
    );

const REVISION_STATUS_LABELS: Record<SellerProductRevisionStatus, string> = {
    pending: "Đang chờ duyệt",
    approved: "Đã duyệt",
    rejected: "Đã từ chối",
    withdrawn: "Đã rút bản sửa",
};

export default function SellerEditProductPage() {
    const { productId } = useParams();
    const { search } = useLocation();
    const { shop } = useOutletContext<{ shop: SellerShop }>();
    const isShopActive = shop.status === "active";

    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<LoadResult | null>(null);

    useEffect(() => {
        if (!productId || !isShopActive) return;

        const controller = new AbortController();
        const { signal } = controller;

        Promise.all([
            getSellerProductDetail(productId, signal),
            getSellerProductRevision(productId, signal),
        ])
            .then(([product, revision]) => {
                if (signal.aborted) return;
                setResult({ productId, attempt, product, revision });
            })
            .catch((error: unknown) => {
                if (signal.aborted) return;
                setResult({
                    productId,
                    attempt,
                    error: getApiErrorMessage(error, "Không thể tải thông tin chỉnh sửa."),
                });
            });

        return () => controller.abort();
    }, [productId, attempt, isShopActive]);

    const current = result?.productId === productId && result?.attempt === attempt
        ? result
        : null;

    const loaded = current && "product" in current ? current : null;
    const canEditProduct = loaded?.product.status === "active"
        || loaded?.product.status === "hidden";

    return (
        <section className="seller-panel" aria-labelledby="seller-edit-product-title">
            <header>
                <Link to={{
                    pathname: productId
                        ? `/seller/products/${encodeURIComponent(productId)}`
                        : "/seller/products",
                    search,
                }}>
                    ← Quay lại
                </Link>
                <h1 id="seller-edit-product-title">Chỉnh sửa sản phẩm</h1>
            </header>

            {!productId && <p role="alert">Thiếu ID sản phẩm.</p>}

            {productId && !isShopActive && (
                <p role="alert">Shop cần hoạt động để chỉnh sửa sản phẩm.</p>
            )}

            {productId && isShopActive && !current && (
                <p role="status">Đang tải thông tin sản phẩm…</p>
            )}

            {isShopActive && current && "error" in current && (
                <>
                    <p role="alert">{current.error}</p>
                    <button type="button" onClick={() => setAttempt((value) => value + 1)}>
                        Thử lại
                    </button>
                </>
            )}

            {isShopActive && loaded && (
                <>
                    <h2>{loaded.product.name}</h2>

                    {!canEditProduct && (
                        <p role="alert">Sản phẩm hiện không thể gửi bản sửa.</p>
                    )}

                    {loaded.revision && (
                        <div>
                            <p>{REVISION_STATUS_LABELS[loaded.revision.status]}</p>

                            {loaded.revision.status === "rejected"
                                && loaded.revision.rejectionReason && (
                                    <p>Lý do từ chối: {loaded.revision.rejectionReason}</p>
                                )}
                        </div>
                    )}

                    {canEditProduct && (
                        <SellerProductRevisionForm
                            key={loaded.product.id}
                            product={loaded.product}
                            revision={loaded.revision}
                            onRevisionChange={(nextRevision) => {
                                setResult((previous) => {
                                    if (
                                        !previous ||
                                        !("product" in previous) ||
                                        previous.productId !== nextRevision.productId ||
                                        previous.attempt !== attempt
                                    ) {
                                        return previous;
                                    }

                                    return { ...previous, revision: nextRevision };
                                });
                            }}
                            onReload={() => setAttempt((value) => value + 1)}
                        />
                    )}
                </>
            )}
        </section>
    );
}