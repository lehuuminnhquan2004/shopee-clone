import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { getPendingProductRevisions, type PendingProductRevisionsPage } from "../../api/adminProductRevisionApi";
import { getApiErrorMessage } from "../../lib/api";


export function AdminProductRevisionsPage() {
    const [params, setParams] = useSearchParams();
    const { search } = useLocation();
    const rawPage = params.get("page");
    const parsedPage = rawPage && /^[1-9]\d{0,3}$/.test(rawPage)
        ? Number(rawPage)
        : 1;
    const page = parsedPage <= 1000 ? parsedPage : 1;

    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<
        { page: number; attempt: number } & (
            | { data: PendingProductRevisionsPage }
            | { error: string }
        )
        | null
    >(null);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;

        getPendingProductRevisions(page, signal)
            .then((data) => {
                if (!signal.aborted) setResult({ page, attempt, data });
            })
            .catch((error: unknown) => {
                if (!signal.aborted) {
                    setResult({
                        page,
                        attempt,
                        error: getApiErrorMessage(error, "Không thể tải danh sách bản sửa."),
                    });
                }
            });

        return () => controller.abort();
    }, [page, attempt]);

    const current = result?.page === page && result.attempt === attempt ? result : null;
    const data = current && "data" in current ? current.data : null;

    function goToPage(nextPage: number) {
        const next = new URLSearchParams(params);
        if (nextPage === 1) next.delete("page");
        else next.set("page", String(nextPage));
        setParams(next);
    }

    const error = current && "error" in current ? current.error : null;
    const isLoading = current === null;

    return (
        <section>
            <h1>Bản sửa sản phẩm chờ duyệt</h1>

            {isLoading && <p>Đang tải...</p>}

            {error && (
                <div role="alert">
                    <p>{error}</p>
                    <button type="button" onClick={() => setAttempt((n) => n + 1)}>
                        Thử lại
                    </button>
                </div>
            )}

            {data && data.items.length === 0 && (
                <p>Không có bản sửa nào ở trang này.</p>
            )}

            {data && data.items.length > 0 && (
                <ul>
                    {data.items.map((item) => (
                        <li key={item.revisionId}>
                            <h3>{item.productName}</h3>
                            <p>Shop: {item.shopName}</p>
                            <p>
                                Cập nhật:{" "}
                                {new Date(item.updatedAt).toLocaleString("vi-VN")}
                            </p>

                            <Link
                                to={{
                                    pathname: `/admin/products/revisions/${encodeURIComponent(item.revisionId)}`,
                                    search,
                                }}
                            >
                                Xem bản sửa
                            </Link>
                        </li>
                    ))}
                </ul>
            )}

            {/* Để ngoài nhánh "rỗng" để trang trống vẫn có nút Trước */}
            {(data || error) && (
                <nav aria-label="Phân trang">
                    <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => goToPage(page - 1)}
                    >
                        Trước
                    </button>

                    <span> Trang {page} </span>

                    <button
                        type="button"
                        disabled={data?.pagination.hasNextPage !== true}
                        onClick={() => goToPage(page + 1)}
                    >
                        Sau
                    </button>
                </nav>
            )}
        </section>
    );
}
