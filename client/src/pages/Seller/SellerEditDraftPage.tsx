import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { getSellerDraft } from "../../api/sellerProductApi";
import type { SellerDraft } from "../../api/sellerProductApi";
import { getApiErrorMessage } from "../../lib/api";
import { SellerProductForm } from "./SellerCreateProductPage";

export default function SellerEditDraftPage() {
    const { productId } = useParams();
    const [result, setResult] = useState<{
        id: string;
        draft?: SellerDraft;
        error?: string;
    } | null>(null);

    useEffect(() => {
        if (!productId) return;
        const controller = new AbortController();
        getSellerDraft(productId, controller.signal)
            .then((draft) => {
                if (!controller.signal.aborted) setResult({ id: productId, draft });
            })
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    setResult({
                        id: productId,
                        error: getApiErrorMessage(error, "Không thể tải bản nháp."),
                    });
                }
            });

        return () => controller.abort();
    }, [productId]);

    const current = result?.id === productId ? result : null;
    if (current?.draft) return <SellerProductForm key={productId} draft={current.draft} />;

    return (
        <section className="seller-panel">
            <h1>Sửa bản nháp</h1>
            {current?.error
                ? <p role="alert">{current.error}</p>
                : <p role="status">Đang tải bản nháp…</p>}
            <Link to="/seller/products/drafts">Về danh sách bản nháp</Link>
        </section>
    );
}
