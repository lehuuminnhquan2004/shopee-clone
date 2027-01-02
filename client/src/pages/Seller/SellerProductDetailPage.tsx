import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useOutletContext, useParams } from "react-router";
import {
    getSellerProductDetail,
    updateSellerModelCommerce,
    updateSellerModelVisibility,
} from "../../api/sellerProductApi";
import { getApiErrorMessage } from "../../lib/api";
import { formatVnd } from "../../lib/format";
import type { SellerProductDetail, SellerProductModelDetail, SellerProductStatus } from "../../types/sellerProduct";
import type { UpdateSellerModelCommercePayload } from "../../types/sellerProduct";
import "./SellerProductDetailPage.css";
import type { SellerShop } from "../../types/shop";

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
type ModelEdit = {
    productId: string;
    modelId: string;
    price: string;
    originalPrice: string;
    stock: string;
    sku: string;
    initialPrice: string;
    initialOriginalPrice: string;
    initialStock: number;
    initialSku: string | null;
};

function readFormInteger(raw: string, min: number, max: number): number | null {
    const text = raw.trim();
    if (!/^\d+$/.test(text)) return null;

    const value = Number(text);
    return Number.isSafeInteger(value) && value >= min && value <= max
        ? value
        : null;
}

export default function SellerProductDetailPage() {
    const { productId } = useParams();
    const { search } = useLocation();
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<LoadResult | null>(null);

    const { shop } = useOutletContext<{ shop: SellerShop }>();
    const [editing, setEditing] = useState<ModelEdit | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");
    const [saveNotice, setSaveNotice] = useState("");
    const [visibilityError, setVisibilityError] = useState("");
    const savingRef = useRef(false);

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

    const hasOpenEdit =
        product !== null &&
        editing?.productId === product.id &&
        product.models.some(
            (model) => model.id === editing.modelId && model.status === "active",
        );

    function startEditing(id: string, model: SellerProductModelDetail) {
        if (savingRef.current || hasOpenEdit) return;

        setEditing({
            productId: id,
            modelId: model.id,
            price: model.price,
            originalPrice: model.originalPrice,
            stock: String(model.stock),
            sku: model.sku ?? "",
            initialPrice: model.price,
            initialOriginalPrice: model.originalPrice,
            initialStock: model.stock,
            initialSku: model.sku,
        });
        setSaveError("");
        setSaveNotice("");
    }

    function reloadStock() {
        if (savingRef.current) return;

        setSaveError("");
        setAttempt((value) => value + 1);
    }

    async function handleVisibility(model: SellerProductModelDetail) {
        if (
            savingRef.current || hasOpenEdit || !product || shop.status !== "active" ||
            (product.status !== "active" && product.status !== "hidden") ||
            model.status === "deleted"
        ) return;

        const action = model.status === "active" ? "hide" : "show";
        savingRef.current = true;
        setSaving(true);
        setSaveNotice("");
        setVisibilityError("");

        try {
            await updateSellerModelVisibility(product.id, model.id, action);
            setSaveNotice(action === "hide" ? "Đã ẩn biến thể." : "Đã hiện lại biến thể.");
        } catch (error) {
            setVisibilityError(getApiErrorMessage(error, "Không thể đổi trạng thái biến thể."));
        } finally {
            setAttempt((value) => value + 1);
            savingRef.current = false;
            setSaving(false);
        }
    }

    async function handleSave(
        event: FormEvent<HTMLFormElement>,
        model: SellerProductModelDetail,
    ) {
        event.preventDefault();

        if (
            savingRef.current ||
            !product ||
            !editing ||
            editing.productId !== product.id ||
            editing.modelId !== model.id ||
            shop.status !== "active" ||
            (product.status !== "active" && product.status !== "hidden") ||
            model.status !== "active"
        ) {
            return;
        }

        setSaveError("");
        setSaveNotice("");

        const payload: UpdateSellerModelCommercePayload = {};

        if (editing.price.trim() !== editing.initialPrice) {
            const price = readFormInteger(editing.price, 1_000, 100_000_000);

            if (price === null) {
                setSaveError("Giá bán phải là số nguyên từ 1.000 đến 100.000.000 đồng.");
                return;
            }

            if (price !== Number(editing.initialPrice)) {
                payload.price = price;
            }
        }

        if (editing.originalPrice.trim() !== editing.initialOriginalPrice) {
            const originalPrice = readFormInteger(editing.originalPrice, 1_000, 100_000_000);

            if (originalPrice === null) {
                setSaveError("Giá gốc phải là số nguyên từ 1.000 đến 100.000.000 đồng.");
                return;
            }

            if (originalPrice !== Number(editing.initialOriginalPrice)) {
                payload.originalPrice = originalPrice;
            }
        }

        if (payload.price !== undefined || payload.originalPrice !== undefined) {
            const price = BigInt(payload.price ?? model.price);
            const originalPrice = BigInt(payload.originalPrice ?? model.originalPrice);

            if (price > originalPrice) {
                setSaveError("Giá bán không được cao hơn giá gốc.");
                return;
            }
        }

        if (editing.stock.trim() !== String(editing.initialStock)) {
            const stock = readFormInteger(editing.stock, 0, 100_000);

            if (stock === null) {
                setSaveError("Tồn thực phải là số nguyên từ 0 đến 100.000.");
                return;
            }

            if (stock !== editing.initialStock) {
                if (stock < model.reservedStock) {
                    setSaveError(
                        `Tồn thực không được thấp hơn số đang giữ (${model.reservedStock}).`,
                    );
                    return;
                }

                payload.stock = stock;
            }
        }

        if (editing.sku.trim() !== (editing.initialSku ?? "")) {
            const sku = editing.sku.trim().normalize("NFC").toUpperCase();

            if (sku.length > 100) {
                setSaveError("SKU sau khi chuẩn hóa không được quá 100 ký tự.");
                return;
            }

            const nextSku = sku || null;
            if (nextSku !== editing.initialSku) {
                payload.sku = nextSku;
            }
        }

        if (
            payload.price === undefined &&
            payload.originalPrice === undefined &&
            payload.stock === undefined &&
            payload.sku === undefined
        ) {
            setSaveError("Bạn chưa thay đổi giá, tồn kho hoặc SKU.");
            return;
        }

        savingRef.current = true;
        setSaving(true);

        try {
            await updateSellerModelCommerce(product.id, model.id, payload);

            setEditing(null);
            setSaveNotice("Đã lưu thay đổi biến thể.");
            setAttempt((value) => value + 1);
        } catch (error) {
            setSaveError(getApiErrorMessage(error, "Không thể lưu thay đổi biến thể."));
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    }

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
            {saveNotice && <p role="status">{saveNotice}</p>}
            {visibilityError && <p role="alert">{visibilityError}</p>}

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

                        {shop.status === "active"
                            && (product.status === "active" || product.status === "hidden") && (
                                <Link to={{
                                    pathname: `/seller/products/${encodeURIComponent(product.id)}/edit`,
                                    search,
                                }}>
                                    Chỉnh sửa nội dung
                                </Link>
                            )}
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
                                            <th scope="col">Thao tác</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {product.models.map((model) => {
                                            const rowEdit =
                                                editing?.productId === product.id && editing.modelId === model.id
                                                    ? editing
                                                    : null;

                                            const canManage =
                                                shop.status === "active" &&
                                                (product.status === "active" || product.status === "hidden");
                                            const canEdit = canManage && model.status === "active";

                                            const hasChanges = rowEdit !== null && (
                                                rowEdit.price.trim() !== rowEdit.initialPrice ||
                                                rowEdit.originalPrice.trim() !== rowEdit.initialOriginalPrice ||
                                                rowEdit.stock.trim() !== String(rowEdit.initialStock) ||
                                                rowEdit.sku.trim() !== (rowEdit.initialSku ?? "")
                                            );

                                            return (
                                                <Fragment key={model.id}>
                                                    <tr>
                                                        <th scope="row">{model.name || "Mặc định"}</th>
                                                        <td>{model.sku ?? "—"}</td>
                                                        <td>{model.gtin ?? "—"}</td>
                                                        <td>{MODEL_STATUS_LABELS[model.status]}</td>
                                                        <td>{formatVnd(model.originalPrice)}</td>
                                                        <td>{formatVnd(model.price)}</td>
                                                        <td>{model.stock}</td>
                                                        <td>{model.reservedStock}</td>
                                                        <td>{Math.max(0, model.stock - model.reservedStock)}</td>

                                                        <td className="seller-product-detail__model-actions">
                                                            {canEdit && (
                                                                <button
                                                                    type="button"
                                                                    aria-expanded={rowEdit !== null}
                                                                    disabled={saving || hasOpenEdit}
                                                                    onClick={() => startEditing(product.id, model)}
                                                                >
                                                                    Tùy chỉnh
                                                                </button>
                                                            )}
                                                            {canManage && model.status !== "deleted" && (
                                                                <button
                                                                    type="button"
                                                                    className="seller-product-detail__visibility"
                                                                    disabled={saving || hasOpenEdit}
                                                                    aria-label={`${model.status === "active" ? "Ẩn" : "Hiện lại"} biến thể ${model.name || model.sku || "mặc định"}`}
                                                                    onClick={() => void handleVisibility(model)}
                                                                >
                                                                    {model.status === "active" ? "Ẩn biến thể" : "Hiện lại"}
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>

                                                    {rowEdit && canEdit && (
                                                        <tr className="seller-product-detail__edit-row">
                                                            <td colSpan={10}>
                                                                <form
                                                                    className="seller-product-detail__edit-form"
                                                                    onSubmit={(event) => void handleSave(event, model)}
                                                                    aria-busy={saving}
                                                                >
                                                                    <label>
                                                                        Giá gốc (₫)
                                                                        <input
                                                                            type="text"
                                                                            inputMode="numeric"
                                                                            value={rowEdit.originalPrice}
                                                                            disabled={saving}
                                                                            onChange={(event) => {
                                                                                const originalPrice = event.target.value;
                                                                                setEditing((current) =>
                                                                                    current ? { ...current, originalPrice } : null,
                                                                                );
                                                                                setSaveError("");
                                                                            }}
                                                                        />
                                                                    </label>

                                                                    <label>
                                                                        Giá bán (₫)
                                                                        <input
                                                                            type="text"
                                                                            inputMode="numeric"
                                                                            value={rowEdit.price}
                                                                            disabled={saving}
                                                                            onChange={(event) => {
                                                                                const price = event.target.value;
                                                                                setEditing((current) =>
                                                                                    current ? { ...current, price } : null,
                                                                                );
                                                                                setSaveError("");
                                                                            }}
                                                                        />
                                                                    </label>

                                                                    <label>
                                                                        Tồn thực
                                                                        <input
                                                                            type="text"
                                                                            inputMode="numeric"
                                                                            value={rowEdit.stock}
                                                                            disabled={saving}
                                                                            onChange={(event) => {
                                                                                const stock = event.target.value;
                                                                                setEditing((current) =>
                                                                                    current ? { ...current, stock } : null,
                                                                                );
                                                                                setSaveError("");
                                                                            }}
                                                                        />
                                                                        <small>Đang giữ: {model.reservedStock}</small>
                                                                    </label>

                                                                    <label>
                                                                        SKU
                                                                        <input
                                                                            type="text"
                                                                            maxLength={100}
                                                                            value={rowEdit.sku}
                                                                            disabled={saving}
                                                                            onChange={(event) => {
                                                                                const sku = event.target.value;
                                                                                setEditing((current) =>
                                                                                    current ? { ...current, sku } : null,
                                                                                );
                                                                                setSaveError("");
                                                                            }}
                                                                        />
                                                                        <small>Để trống nếu biến thể không cần SKU.</small>
                                                                    </label>

                                                                    {saveError && (
                                                                        <div className="seller-product-detail__edit-feedback">
                                                                            <p role="alert">{saveError}</p>
                                                                            <button
                                                                                type="button"
                                                                                disabled={saving}
                                                                                onClick={reloadStock}
                                                                            >
                                                                                Tải lại số kho
                                                                            </button>
                                                                        </div>
                                                                    )}

                                                                    <div className="seller-product-detail__edit-actions">
                                                                        <button
                                                                            type="button"
                                                                            disabled={saving}
                                                                            onClick={() => {
                                                                                setEditing(null);
                                                                                setSaveError("");
                                                                            }}
                                                                        >
                                                                            Hủy
                                                                        </button>
                                                                        <button type="submit" disabled={saving || !hasChanges}>
                                                                            {saving ? "Đang lưu…" : "Lưu"}
                                                                        </button>
                                                                    </div>
                                                                </form>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </Fragment>
                                            );
                                        })}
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
