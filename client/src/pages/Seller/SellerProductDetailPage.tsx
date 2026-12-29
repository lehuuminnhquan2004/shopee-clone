import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { getSellerProductDetail } from "../../api/sellerProductApi";
import { getApiErrorMessage } from "../../lib/api";
import { formatVnd } from "../../lib/format";
import type { SellerProductDetail, SellerProductStatus } from "../../types/sellerProduct";
import "./SellerProductDetailPage.css";

const PRODUCT_STATUS_LABELS: Record<SellerProductStatus, string> = {
    draft: "Bản nháp",
    pending_review: "Chờ duyệt",
    rejected: "Bị từ chối",
    active: "Đang bán",
    hidden: "Đang ẩn",
    banned: "Bị cấm",
};

const MODEL_STATUS_LABELS: Record<
    SellerProductDetail["models"][number]["status"],
    string
> = {
    active: "Đang bật",
    hidden: "Đang ẩn",
    deleted: "Đã xóa",
};

const dateTime = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
});

type LoadResult = {
    productId: string;
    attempt: number;
} & (
        { data: SellerProductDetail } |
        { error: string }
    );

export default function SellerProductDetailPage() {
    const { productId } = useParams();
    const { search } = useLocation();
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<LoadResult | null>(null);

    useEffect(() => {
        if (!productId) return;

        const controller = new AbortController();

        getSellerProductDetail(productId, controller.signal)
            .then((data) => {
                if (!controller.signal.aborted) {
                    setResult({ productId, attempt, data });
                }
            })
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    setResult({
                        productId,
                        attempt,
                        error: getApiErrorMessage(error, "Không thể tải chi tiết sản phẩm."),
                    });
                }
            });

        return () => controller.abort();
    }, [productId, attempt]);

    const current = result && result.productId === productId && result.attempt === attempt
        ? result
        : null;
    const product = current && "data" in current ? current.data : null;

    return (
        <section className="seller-product-detail" aria-labelledby="seller-product-detail-title">
            <header className="seller-product-detail__header">
                <Link to={{ pathname: "/seller/products", search }}>
                    ← Về danh sách sản phẩm
                </Link>
                <h1 id="seller-product-detail-title">Chi tiết sản phẩm</h1>
            </header>

            {!productId && <p role="alert">Thiếu ID sản phẩm.</p>}
            {productId && !current && <p role="status">Đang tải sản phẩm…</p>}

            {current && "error" in current && (
                <div className="seller-panel">
                    <p role="alert">{current.error}</p>
                    <button type="button" onClick={() => setAttempt((value) => value + 1)}>
                        Thử lại
                    </button>
                </div>
            )}

            {product && (
                <>
                    <section className="seller-panel">
                        <h2>{product.name}</h2>
                        <dl className="seller-product-detail__facts">
                            <div>
                                <dt>Trạng thái</dt>
                                <dd>{PRODUCT_STATUS_LABELS[product.status]}</dd>
                            </div>
                            <div>
                                <dt>Danh mục</dt>
                                <dd>{product.category.name}</dd>
                            </div>
                            <div>
                                <dt>Tình trạng</dt>
                                <dd>{product.conditionType === "new" ? "Hàng mới" : "Đã qua sử dụng"}</dd>
                            </div>

                            <div>
                                <dt>Cân nặng</dt>
                                <dd>
                                    {product.weightGram > 0
                                        ? `${product.weightGram.toLocaleString("vi-VN")} g`
                                        : "Chưa cập nhật"}
                                </dd>
                            </div>

                            <div>
                                <dt>Kích thước (Dài × Rộng × Cao)</dt>
                                <dd>
                                    {product.lengthCm === null &&
                                        product.widthCm === null &&
                                        product.heightCm === null
                                        ? "Chưa cập nhật"
                                        : `${product.lengthCm ?? "—"} × ${product.widthCm ?? "—"} × ${product.heightCm ?? "—"} cm`}
                                </dd>
                            </div>

                            <div>
                                <dt>Ngày tạo</dt>
                                <dd>
                                    <time dateTime={product.createdAt}>
                                        {dateTime.format(new Date(product.createdAt))}
                                    </time>
                                </dd>
                            </div>
                            <div>
                                <dt>Cập nhật lần cuối</dt>
                                <dd>
                                    <time dateTime={product.updatedAt}>
                                        {dateTime.format(new Date(product.updatedAt))}
                                    </time>
                                </dd>
                            </div>
                        </dl>

                        <h3>Mô tả sản phẩm</h3>
                        <p className="seller-product-detail__description">
                            {product.description || "Chưa có mô tả."}
                        </p>
                    </section>

                    <section className="seller-panel">
                        <h2>Ảnh sản phẩm</h2>
                        {product.images.length === 0 ? (
                            <p>Chưa có ảnh sản phẩm.</p>
                        ) : (
                            <ul className="seller-product-detail__images">
                                {product.images.map((image, index) => (
                                    <li key={image.id}>
                                        <img
                                            src={image.url}
                                            alt={`${product.name} · Ảnh ${index + 1}`}
                                            loading="lazy"
                                        />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <section className="seller-panel">
                        <h2>Biến thể, giá và tồn kho</h2>
                        {product.models.length === 0 ? (
                            <p>Chưa có biến thể.</p>
                        ) : (
                            <div className="seller-product-detail__table-wrap">
                                <table aria-label="Giá và tồn kho theo biến thể">
                                    <thead>
                                        <tr>
                                            <th scope="col">Biến thể</th>
                                            <th scope="col">SKU</th>
                                            <th scope="col">GTIN</th>
                                            <th scope="col">Trạng thái</th>
                                            <th scope="col">Giá gốc</th>
                                            <th scope="col">Giá bán</th>
                                            <th scope="col">Tồn thực</th>
                                            <th scope="col">Đang giữ</th>
                                            <th scope="col">Tồn khả dụng</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {product.models.map((model) => (
                                            <tr key={model.id}>
                                                <th scope="row">{model.name || "Mặc định"}</th>
                                                <td>{model.sku ?? "—"}</td>
                                                <td>{model.gtin ?? "—"}</td>
                                                <td>{MODEL_STATUS_LABELS[model.status]}</td>
                                                <td>{formatVnd(model.originalPrice)}</td>
                                                <td>{formatVnd(model.price)}</td>
                                                <td>{model.stock}</td>
                                                <td>{model.reservedStock}</td>
                                                <td>{Math.max(0, model.stock - model.reservedStock)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </>
            )}
        </section>
    );
}