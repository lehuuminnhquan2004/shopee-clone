import { useParams, useSearchParams } from 'react-router';
import { useState, useEffect } from 'react';
import type { CategoryChild } from '../types/category';
import { getCategoryById, getCategoryChildren } from '../api/categoriesApi';
import { getApiErrorMessage } from '../lib/api';
import ProductSection, { type ProductSort } from '../components/products/ProductSection';
import ProductFilters from "../components/products/ProductFilters";


export default function CategoryPage() {
    const { categoryId } = useParams();
    const [searchParams, setSearchParams] = useSearchParams();

    const requestedChildId = searchParams.get("child");
    const requestedSort = searchParams.get("sort");
    const minPrice = searchParams.get("minPrice") ?? undefined;
    const maxPrice = searchParams.get("maxPrice") ?? undefined;
    const minRating = searchParams.get("minRating") ?? undefined;


    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [children, setChildren] = useState<CategoryChild[] | []>([]);
    const [parent, setParent] = useState<CategoryChild | null>(null);

    const sort: ProductSort =
        requestedSort === "best_selling" ||
            requestedSort === "price_asc" ||
            requestedSort === "price_desc"
            ? requestedSort
            : "newest";

    const rawPage = searchParams.get("page") ?? "1";
    const page = /^[1-9]\d*$/.test(rawPage) && Number.isSafeInteger(Number(rawPage))
        ? Number(rawPage)
        : 1;

    function categoryPageUrl(nextPage: number) {
        const next = new URLSearchParams(searchParams);
        next.set("page", String(nextPage));

        return `/categories/${encodeURIComponent(categoryId ?? "")}?${next.toString()}`;
    }

    // Chỉ dùng ID con sau khi xác nhận nó thuộc đúng danh mục cha.
    const currentParent = parent?.id === categoryId ? parent : null;
    const selectedChild = currentParent
        ? children.find((child) => child.id === requestedChildId)
        : undefined;

    const selectedCategoryId = selectedChild?.id ?? currentParent?.id;

    function updateQuery(field: "child" | "sort", value: string) {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            if (value) next.set(field, value);
            else next.delete(field);
            next.delete("page");
            return next;
        });
    }

    useEffect(() => {
        let ignore = false;
        if (!categoryId) return;
        const id = categoryId;


        async function loadCategory() {

            setLoading(true)
            setError(null);
            setChildren([]);
            setParent(null)
            try {
                const [parentData, childrenData] = await Promise.all([
                    getCategoryById(id),
                    getCategoryChildren(id)
                ])
                if (!ignore) {
                    setParent(parentData)
                    setChildren(childrenData)
                }
            } catch (error) {
                if (!ignore) {
                    setError(getApiErrorMessage(error, 'Không lấy được danh mục'));
                }
            } finally {
                if (!ignore) setLoading(false);
            }
        }
        loadCategory();
        return () => {
            ignore = true;
        }
    }, [categoryId])

    return (
        <div className="category-page">
            <aside className="category-page__sidebar">
                <h2>Danh mục</h2>

                {loading && <p role="status">Đang tải danh mục…</p>}
                {error && <p role="alert">{error}</p>}

                {!loading && !error && currentParent && (
                    <nav aria-label="Danh mục sản phẩm">
                        <button
                            type="button"
                            className='category-filter__parent'
                            aria-pressed={!selectedChild}
                            onClick={() => updateQuery("child", "")}
                        >
                            {currentParent.name}
                        </button>

                        <ul>
                            {children.map((child) => (
                                <li key={child.id}>
                                    <button
                                        type="button"
                                        aria-pressed={selectedChild?.id === child.id}
                                        onClick={() => updateQuery("child", child.id)}
                                    >
                                        {child.name}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </nav>
                )}
                {!loading && !error && currentParent && <ProductFilters />}
            </aside>

            <section className="category-page__content">
                {!loading && !error && selectedCategoryId && (
                    <>
                        <div
                            className="category-page__sort"
                            role="group"
                            aria-label="Sắp xếp sản phẩm"
                        >
                            <span>Sắp xếp theo</span>

                            <button
                                type="button"
                                aria-pressed={sort === "newest"}
                                onClick={() => updateQuery("sort", "")}
                            >
                                Mới nhất
                            </button>

                            <button
                                type="button"
                                aria-pressed={sort === "best_selling"}
                                onClick={() => updateQuery("sort", "best_selling")}
                            >
                                Bán chạy
                            </button>

                            <label>
                                <select
                                    aria-label="Sắp xếp theo giá"
                                    value={
                                        sort === "price_asc" || sort === "price_desc"
                                            ? sort
                                            : ""
                                    }
                                    onChange={(event) =>
                                        updateQuery("sort", event.target.value)
                                    }
                                >
                                    <option value="" disabled>Giá</option>
                                    <option value="price_asc">Giá tăng dần</option>
                                    <option value="price_desc">Giá giảm dần</option>
                                </select>
                            </label>
                        </div>

                        <ProductSection
                            key={JSON.stringify([selectedCategoryId, minPrice, maxPrice, minRating])}
                            categoryId={selectedCategoryId}
                            sort={sort}
                            minPrice={minPrice}
                            maxPrice={maxPrice}
                            minRating={minRating}
                            pagination={{
                                page,
                                pageSize: 20,
                                getPageUrl: categoryPageUrl,
                            }}
                        />
                    </>
                )}
            </section>
        </div>
    );
}
