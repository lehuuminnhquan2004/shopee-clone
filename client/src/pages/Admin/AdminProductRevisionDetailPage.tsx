import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import {
    getAdminProductRevision,
    type AdminProductRevisionDetail,
} from "../../api/adminProductRevisionApi";
import { getApiErrorMessage } from "../../lib/api";
import AdminProductRevisionComparison from "../../components/admin/AdminProductRevisionComparison";
import AdminProductRevisionActions from "../../components/admin/AdminProductRevisionActions";

type LoadResult = {
    revisionId: string;
    attempt: number;
} & (
        | { detail: AdminProductRevisionDetail }
        | { error: string }
    );

export default function AdminProductRevisionDetailPage() {
    const { revisionId } = useParams();
    const { search } = useLocation();

    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<LoadResult | null>(null);

    useEffect(() => {
        if (!revisionId) return;

        const controller = new AbortController();
        const { signal } = controller;

        getAdminProductRevision(revisionId, signal)
            .then((detail) => {
                if (signal.aborted) return;
                setResult({ revisionId, attempt, detail });
            })
            .catch((error: unknown) => {
                if (signal.aborted) return;
                setResult({
                    revisionId,
                    attempt,
                    error: getApiErrorMessage(error, "Không thể tải bản sửa."),
                });
            });

        return () => controller.abort();
    }, [revisionId, attempt]);

    const currentResult =
        result && result.revisionId === revisionId && result.attempt === attempt
            ? result
            : null;

    const detail = currentResult && "detail" in currentResult
        ? currentResult.detail
        : null;

    return (
        <section aria-labelledby="admin-revision-title">
            <Link to={{ pathname: "/admin/products/revisions", search }}>
                ← Về danh sách chờ duyệt
            </Link>

            <h1 id="admin-revision-title">Chi tiết bản sửa sản phẩm</h1>

            {!revisionId && <p role="alert">Thiếu ID bản sửa.</p>}

            {revisionId && !currentResult && (
                <p role="status">Đang tải bản sửa…</p>
            )}

            {currentResult && "error" in currentResult && (
                <>
                    <p role="alert">{currentResult.error}</p>
                    <button type="button" onClick={() => setAttempt((value) => value + 1)}>
                        Tải lại
                    </button>
                </>
            )}

            {detail && (
                <>
                    <p>Phiên bản {detail.version}</p>

                    <AdminProductRevisionComparison detail={detail} />

                    <AdminProductRevisionActions
                        key={`${detail.revisionId}-${attempt}`}
                        detail={detail}
                        search={search}
                        onReload={() => setAttempt((value) => value + 1)}
                    />
                </>
            )}

        </section>
    );
}