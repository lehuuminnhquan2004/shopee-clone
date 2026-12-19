import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { searchProducts } from "../api/productsApi";
import ProductCard from "../components/products/ProductCard";
import { getApiErrorMessage } from "../lib/api";
import "../components/products/ProductSection.css";
import type { SearchProductsResponse } from "../types/product";

type SearchResult =
    | { data: SearchProductsResponse }
    | { error: string };

function searchPageUrl(query: string, page: number) {
    const params = new URLSearchParams({
        q: query,
        page: String(page),
    });

    return `/search?${params.toString()}`;
}

function SearchResults({ query, page }: { query: string; page: number }) {
    const [result, setResult] = useState<SearchResult | null>(null);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        async function load() {
            try {
                const data = await searchProducts(query, page, controller.signal);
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
    }, [query, page, retry]);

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

    const { products, pagination } = result.data;

    return (
        <>
            {products.length === 0 ? (
                <p>Không tìm thấy sản phẩm trên trang này.</p>
            ) : (
                <div className="product-grid">
                    {products.map((product) => (
                        <ProductCard key={product.id} product={product} />
                    ))}
                </div>
            )}

            {(page > 1 || pagination.hasNextPage) && (
                <nav aria-label="Phân trang kết quả tìm kiếm">
                    {page > 1 && (
                        <Link to={searchPageUrl(query, page - 1)}>
                            Trang trước
                        </Link>
                    )}

                    <span> Trang {page} </span>

                    {pagination.hasNextPage && (
                        <Link to={searchPageUrl(query, page + 1)}>
                            Trang sau
                        </Link>
                    )}
                </nav>
            )}
        </>
    );
}

export default function SearchResultsPage() {
    const [params] = useSearchParams();
    const query = (params.get("q") ?? "").trim();
    const rawPage = params.get("page") ?? "1";

    const page = /^[1-9]\d{0,3}$/.test(rawPage) && Number(rawPage) <= 1000
        ? Number(rawPage)
        : 1;

    return (
        <section>
            <h1>{query ? `Kết quả cho “${query}”` : "Tìm kiếm sản phẩm"}</h1>

            {query ? (
                <SearchResults
                    key={JSON.stringify([query, page])}
                    query={query}
                    page={page}
                />
            ) : (
                <p>Nhập từ khóa vào ô tìm kiếm để xem sản phẩm.</p>
            )}
        </section>
    );
}