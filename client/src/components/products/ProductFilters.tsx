import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useSearchParams } from "react-router";
import { getCategories } from "../../api/categoriesApi";
import type { CategoryCardData } from "../../types/category";
import "./ProductFilters.css";

export default function ProductFilters({ includeCategory = false }: { includeCategory?: boolean }) {
    const [params, setParams] = useSearchParams();
    const [categories, setCategories] = useState<CategoryCardData[]>([]);
    const [categoryStatus, setCategoryStatus] =
        useState<"loading" | "ready" | "error">("loading");
    const [priceError, setPriceError] = useState<string | null>(null);

    const categoryId = includeCategory ? params.get("categoryId") ?? "" : "";
    const minPrice = params.get("minPrice") ?? "";
    const maxPrice = params.get("maxPrice") ?? "";
    const minRating = params.get("minRating");

    useEffect(() => {
        if (!includeCategory) return;

        const controller = new AbortController();

        getCategories(controller.signal)
            .then((data) => {
                if (controller.signal.aborted) return;
                setCategories(data);
                setCategoryStatus("ready");
            })
            .catch(() => {
                if (!controller.signal.aborted) setCategoryStatus("error");
            });

        return () => controller.abort();
    }, [includeCategory]);

    function toggleRating(rating: number) {
        const value = String(rating);

        setParams((current) => {
            const next = new URLSearchParams(current);

            if (next.get("minRating") === value) {
                next.delete("minRating");
            } else {
                next.set("minRating", value);
            }

            next.delete("page");
            return next;
        });
    }

    function handleApply(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const form = new FormData(event.currentTarget);
        const from = String(form.get("minPrice") ?? "").trim();
        const to = String(form.get("maxPrice") ?? "").trim();

        const validPrice = (value: string) =>
            /^(0|[1-9]\d{0,8})$/.test(value) && Number(value) <= 100_000_000;

        if ((from && !validPrice(from)) || (to && !validPrice(to))) {
            setPriceError("Vui lòng nhập số nguyên từ 0 đến 100.000.000₫.");
            return;
        }

        if (from && to && Number(from) > Number(to)) {
            setPriceError("Giá từ không được lớn hơn giá đến.");
            return;
        }

        setPriceError(null);
        setParams((current) => {
            const next = new URLSearchParams(current);

            const filters = {
                ...(includeCategory ? { categoryId: String(form.get("categoryId") ?? categoryId) } : {}),
                minPrice: from,
                maxPrice: to,
            };

            for (const [key, value] of Object.entries(filters)) {
                if (value) next.set(key, value);
                else next.delete(key);
            }

            next.delete("page");
            return next;
        });
    }

    function clearFilters() {
        setPriceError(null);
        setParams((current) => {
            const next = new URLSearchParams(current);
            if (includeCategory) {
                next.delete("categoryId");
            }
            next.delete("minRating");
            next.delete("minPrice");
            next.delete("maxPrice");
            next.delete("page");
            return next;
        });
    }

    return (
        <>
            <form
                key={JSON.stringify([categoryId, minPrice, maxPrice])}
                className="product-filters"
                onSubmit={handleApply}
                aria-label="Lọc sản phẩm"
            >
                {includeCategory && <label className="product-filters__category">
                    Danh mục
                    <select
                        name="categoryId"
                        defaultValue={categoryId}
                        disabled={categoryStatus !== "ready"}
                        key={JSON.stringify([categoryId, categoryStatus])}
                    >
                        <option value="">Tất cả danh mục</option>

                        {categoryId && !categories.some((item) => item.id === categoryId) && (
                            <option value={categoryId}>Danh mục đang lọc</option>
                        )}

                        {categories.map((category) => (
                            <option key={category.id} value={category.id}>
                                {category.name}
                            </option>
                        ))}
                    </select>
                </label>}

                <fieldset className="product-filters__price">
                    <legend>Khoảng giá</legend>
                    <div className="product-filters__price-inputs">
                        <label>
                            Từ (₫)
                            <input
                                name="minPrice"
                                inputMode="numeric"
                                placeholder="0"
                                defaultValue={minPrice}
                            />
                        </label>
                        <label>
                            Đến (₫)
                            <input
                                name="maxPrice"
                                inputMode="numeric"
                                placeholder="500000"
                                defaultValue={maxPrice}
                            />
                        </label>
                    </div>
                    {priceError && <p className="product-filters__error" role="alert">{priceError}</p>}
                </fieldset>

                <button className="product-filters__apply" type="submit">Áp dụng</button>
                <button
                    className="product-filters__reset"
                    type="button"
                    onClick={(event) => {
                        event.currentTarget.form?.reset();
                        clearFilters();
                    }}
                >
                    Xóa bộ lọc
                </button>

                <fieldset className="product-filters__ratings">
                    <legend>Đánh giá</legend>

                    {[5, 4, 3, 2, 1].map((rating) => (
                        <button
                            key={rating}
                            type="button"
                            className="product-filters__rating"
                            aria-pressed={minRating === String(rating)}
                            aria-label={rating === 5 ? "5 sao" : `Từ ${rating} sao trở lên`}
                            onClick={() => toggleRating(rating)}
                        >
                            <span className="product-filters__stars" aria-hidden="true">
                                {"★".repeat(rating)}{"☆".repeat(5 - rating)}
                            </span>
                            {rating < 5 && <span>trở lên</span>}
                        </button>
                    ))}
                </fieldset>

            </form>

            {includeCategory && categoryStatus === "loading" && <p role="status">Đang tải danh mục…</p>}
            {includeCategory && categoryStatus === "error" && <p role="alert">Không thể tải danh mục.</p>}
        </>
    );
}
