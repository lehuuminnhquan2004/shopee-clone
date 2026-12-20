import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { searchProducts } from "../api/productsApi";
import ProductCard from "../components/products/ProductCard";
import { getApiErrorMessage } from "../lib/api";
import "../components/products/ProductSection.css";
import type { ProductSearchSort, SearchProductsResponse } from "../types/product";
import "./SearchResultsPage.css"

type SearchResult =
    | { data: SearchProductsResponse }
    | { error: string };

const SORT_OPTIONS = [
    { value: "relevance", label: "Liên quan" },
    { value: "newest", label: "Mới nhất" },
    { value: "best_selling", label: "Bán chạy" },
    { value: "price_asc", label: "Giá thấp đến cao" },
    { value: "price_desc", label: "Giá cao đến thấp" },
] as const satisfies readonly { value: ProductSearchSort; label: string }[];

function searchPageUrl(query: string, page: number, sort: ProductSearchSort) {
    const params = new URLSearchParams({
        q: query,
        page: String(page),
        sort,
    });

    return `/search?${params.toString()}`;
}

function SearchResults({ query, page, sort }: { query: string; page: number; sort: ProductSearchSort }) {
    const [result, setResult] = useState<SearchResult | null>(null);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        async function load() {
            try {
                const data = await searchProducts(query, page, sort, controller.signal);
                if (!controller.signal.aborted) setResult({ data });
            } catch (err: unknown) {
                if (!controller.signal.aborted) {
                    setResult({
                        error: getApiErrorMessage(
                            err,
                            "Không thể tải kết quả tìm kiếm.",
                        ),
                    });
                }
            }
        }

        void load();

        return () => controller.abort();
    }, [query, page, retry, sort]);

    if (!result) {
        return <p role="status">Đang tìm sản phẩm…</p>;
    }

    if ("error" in result) {
        return (
            <div>
                <p role="alert">{result.error}</p>
                <button
                    type="button"
                    onClick={() => {
                        setResult(null);
                        setRetry((count) => count + 1);
                    }}
                >
                    Thử lại
                </button>
            </div>
        );
    }

    const { products, matchType, pagination } = result.data;

    return (
        <>
            {products.length === 0 ? (
                <p>Không tìm thấy sản phẩm trên trang này.</p>
            ) : (
                <>
                    {matchType === "fuzzy" ? <p>Kết quả gần giống</p> : ""}
                    <div className="product-grid">
                        {products.map((product) => (
                            <ProductCard key={product.id} product={product} />
                        ))}
                    </div>
                </>
            )}

            {(page > 1 || pagination.hasNextPage) && (
                <nav aria-label="Phân trang kết quả tìm kiếm">
                    {page > 1 && (
                        <Link to={searchPageUrl(query, page - 1, sort)}>
                            Trang trước
                        </Link>
                    )}

                    <span> Trang {page} </span>

                    {pagination.hasNextPage && (
                        <Link to={searchPageUrl(query, page + 1, sort)}>
                            Trang sau
                        </Link>
                    )}
                </nav>
            )}
        </>
    );
}

export default function SearchResultsPage() {
    const [params, setParams] = useSearchParams();
    const rawSort = params.get("sort");
    const sort = SORT_OPTIONS.find((option) => option.value === rawSort)?.value ?? "relevance";
    const query = (params.get("q") ?? "").trim();
    const rawPage = params.get("page") ?? "1";

    const page = /^[1-9]\d{0,3}$/.test(rawPage) && Number(rawPage) <= 1000
        ? Number(rawPage)
        : 1;

    return (
        <section>
            {query && (
                <label className="search-results__sort">
                    <select
                        value={sort}
                        onChange={(event) => {
                            const value = event.currentTarget.value;

                            setParams((current) => {
                                const next = new URLSearchParams(current);
                                next.set("sort", value);
                                next.delete("page");
                                return next;
                            });
                        }}
                    >
                        {SORT_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </label>
            )}
            {query ? (

                <SearchResults
                    key={JSON.stringify([query, page, sort])}
                    query={query}
                    page={page}
                    sort={sort}
                />
            ) : (
                <p>Nhập từ khóa vào ô tìm kiếm để xem sản phẩm.</p>
            )}
        </section>
    );
}