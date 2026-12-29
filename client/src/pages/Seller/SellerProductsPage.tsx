import { useEffect, useRef, useState } from "react";
import type { SellerProductsPageData, SellerProductStatus, SellerProductSummary } from "../../types/sellerProduct";
import { deleteSellerProduct, getSellerProducts, updateSellerProductVisibility } from "../../api/sellerProductApi";
import { Link, useOutletContext, useSearchParams } from "react-router";
import type { SellerShop } from "../../types/shop";
import { getApiErrorMessage } from "../../lib/api";
import { formatVnd } from "../../lib/format";
import './SellerProductsPage.css'

type ProductFilter = SellerProductStatus | "all";

const STATUS_LABELS: Record<SellerProductStatus, string> = {
    draft: "Bản nháp",
    pending_review: "Chờ duyệt",
    rejected: "Bị từ chối",
    active: "Đang bán",
    hidden: "Đang ẩn",
    banned: "Bị cấm",
};

const FILTERS: ProductFilter[] = [
    "all", "active", "hidden", "pending_review", "draft", "rejected", "banned",
];

type ListResult = {
    filter: ProductFilter;
    page: number;
    reload: number;
} & (
        | { data: SellerProductsPageData }
        | { error: string }
    );

export function SellerProductsPage() {
    const { shop } = useOutletContext<{ shop: SellerShop }>();
    const [searchParams, setSearchParams] = useSearchParams();
    const listSearch = searchParams.toString();
    const filter = FILTERS.find((value) => value === searchParams.get("status")) ?? "all";
    const rawPage = Number(searchParams.get("page") ?? 1);
    const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
    const [reload, setReload] = useState(0);
    const [result, setResult] = useState<ListResult | null>(null);

    const [busyProductId, setBusyProductId] = useState<string | null>(null);
    const [notice, setNotice] = useState("");
    const [actionError, setActionError] = useState("");
    const busyRef = useRef(false);


    const current =
        result?.filter === filter && result.page === page && result.reload === reload
            ? result
            : null;

    function setPage(value: number) {
        setSearchParams((params) => {
            params.set("page", String(value));
            return params;
        });
    }

    function changeFilter(value: ProductFilter) {
        setSearchParams({ status: value, page: "1" });
        setNotice("");
        setActionError("");
    }

    useEffect(() => {
        const controller = new AbortController();
        const request = { filter, page, reload };

        async function load() {
            try {
                const data = await getSellerProducts(
                    { page, limit: 20, status: filter === "all" ? undefined : filter },
                    controller.signal,
                );

                if (controller.signal.aborted) return;

                //lùi về trang 1 nếu đường dẫn chứa 1 page không tồn tại
                if (page > 1 && data.products.length === 0) {
                    setSearchParams((currentParams) => {
                        const nextParams = new URLSearchParams(currentParams);
                        nextParams.set("page", "1");
                        return nextParams;
                    }, { replace: true });

                    return;
                }

                setResult({ ...request, data });
            } catch (error) {
                if (controller.signal.aborted) return;

                setResult({
                    ...request,
                    error: getApiErrorMessage(error, "Không thể tải danh sách sản phẩm."),
                });
            }
        }

        void load();

        return () => controller.abort();
    }, [filter, page, reload,setSearchParams]);


    //Xu ly hide show delete
    async function handleAction(
        product: SellerProductSummary,
        action: "hide" | "show" | "delete",
    ) {
        if (busyRef.current || shop.status !== "active") return;

        if (action === "delete" && !window.confirm(`Xóa sản phẩm “${product.name}”?`)) {
            return;
        }

        busyRef.current = true;
        setBusyProductId(product.id);
        setNotice("");
        setActionError("");

        try {
            if (action === "delete") {
                await deleteSellerProduct(product.id);
                setNotice("Đã xóa sản phẩm.");
            } else {
                await updateSellerProductVisibility(product.id, action);
                setNotice(action === "hide" ? "Đã ẩn sản phẩm." : "Đã hiện lại sản phẩm.");
            }
        } catch (error) {
            setActionError(getApiErrorMessage(error, "Không thể cập nhật sản phẩm."));
        } finally {
            setReload((value) => value + 1);
            busyRef.current = false;
            setBusyProductId(null);
        }
    }

    const data = current && "data" in current ? current.data : null;
    const locked = busyProductId !== null || shop.status !== "active";

    return (
        <div className="seller-products">
            <header className="seller-products__header">
                <h1>Sản phẩm của tôi</h1>
                {shop.status === "active" && (
                    <Link className="seller-products__add" to="/seller/products/new">
                        Thêm sản phẩm
                    </Link>
                )}
            </header>

            <div className="seller-products__tabs">
                {FILTERS.map((value) => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={filter === value}
                        onClick={() => {
                            if (filter !== value) changeFilter(value);
                        }}
                    >
                        {value === "all" ? "Tất cả" : STATUS_LABELS[value]}
                    </button>
                ))}
            </div>

            {notice && <p className="seller-products__notice" role="status">{notice}</p>}
            {actionError && <p className="seller-products__error" role="alert">{actionError}</p>}

            {!current && <p className="seller-products__empty" role="status">Đang tải…</p>}

            {current && "error" in current && (
                <div className="seller-products__empty">
                    <p className="seller-products__error" role="alert">{current.error}</p>
                    <button
                        type="button"
                        className="seller-products__retry"
                        onClick={() => setReload((value) => value + 1)}
                    >
                        Thử lại
                    </button>
                </div>
            )}

            {data && data.products.length === 0 && (
                <p className="seller-products__empty">Chưa có sản phẩm nào.</p>
            )}

            {data && data.products.length > 0 && (
                <ul className="seller-products__list">
                    {data.products.map((product) => (
                        <li key={product.id} className="seller-products__item">
                            {product.imageUrl ? (
                                <img className="seller-products__image" src={product.imageUrl} alt="" />
                            ) : (
                                <div className="seller-products__image" />
                            )}

                            <div className="seller-products__info">
                                <strong>{product.name}</strong>
                                <p>
                                    {product.minPrice === null
                                        ? "Chưa có giá"
                                        : product.minPrice === product.maxPrice || product.maxPrice === null
                                            ? formatVnd(product.minPrice)
                                            : `${formatVnd(product.minPrice)} – ${formatVnd(product.maxPrice)}`}
                                </p>
                                <p>{STATUS_LABELS[product.status]} · Đã bán {product.soldCount}</p>
                                <p>Tồn có thể bán: {product.availableStock}</p>
                            </div>

                            <div className="seller-products__actions">
                                {product.status === "draft" && !locked && (
                                    <Link
                                        to={`/seller/products/drafts/${encodeURIComponent(product.id)}/edit`}
                                    >
                                        Sửa bản nháp
                                    </Link>
                                )}
                                {(product.status === "active" || product.status === "hidden") && (
                                    <button
                                        type="button"
                                        disabled={locked}
                                        onClick={() => void handleAction(
                                            product,
                                            product.status === "active" ? "hide" : "show",
                                        )}
                                    >
                                        {product.status === "active" ? "Ẩn" : "Hiện"}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="seller-products__delete"
                                    disabled={locked}
                                    onClick={() => void handleAction(product, "delete")}
                                >
                                    {busyProductId === product.id ? "Đang xử lý…" : "Xóa"}
                                </button>
                                <Link
                                    to={{
                                        pathname: `/seller/products/${encodeURIComponent(product.id)}`,
                                        search: listSearch ? `?${listSearch}` : "",
                                    }}
                                >
                                    Xem chi tiết
                                </Link>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {data && (page > 1 || data.pagination.hasNextPage) && (
                <div className="seller-products__pagination">
                    <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
                        Trang trước
                    </button>
                    <span>Trang {page}</span>
                    <button
                        type="button"
                        disabled={!data.pagination.hasNextPage}
                        onClick={() => setPage(page + 1)}
                    >
                        Trang sau
                    </button>
                </div>
            )}
        </div>
    );

}
