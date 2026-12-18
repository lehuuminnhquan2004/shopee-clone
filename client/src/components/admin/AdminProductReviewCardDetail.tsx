import type { PendingProduct } from "../../api/adminProductReviewApi";
import { formatVnd } from "../../lib/format";

type ReviewAction = "approve" | "reject";

type Props = {
    product: PendingProduct;
    busyId: string | null;
    onReview: (id: string, action: ReviewAction) => void | Promise<void>;
};

export default function AdminProductReviewCardDetail({ product, busyId, onReview }: Props) {
    return (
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
                    onClick={() => void onReview(product.id, "approve")}
                >
                    Duyệt đăng bán
                </button>
                <button
                    className="admin-product-review__reject"
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void onReview(product.id, "reject")}
                >
                    Từ chối
                </button>
                {busyId === product.id && <p role="status">Đang xử lý…</p>}
            </div>
        </article>
    );
}