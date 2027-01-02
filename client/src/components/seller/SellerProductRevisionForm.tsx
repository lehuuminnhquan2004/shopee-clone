
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { getCategoryById } from "../../api/categoriesApi";
import SellerCategoryPicker from "../../components/seller/SellerCategoryPicker";
import type {
    SellerProductDetail,
    SellerProductRevision,
    SellerProductRevisionPayload,
} from "../../types/sellerProduct";
import { saveSellerProductRevision, uploadSellerProductImage, withdrawSellerProductRevision } from "../../api/sellerProductApi";
import { getApiErrorMessage } from "../../lib/api";
import axios from "axios";

type Props = {
    product: SellerProductDetail;
    revision: SellerProductRevision | null;
    onRevisionChange: (revision: SellerProductRevision) => void;
    onReload: () => void;
};

type FormImage = {
    key: string | null;
    url: string;
};

type FormValues = {
    name: string;
    description: string;
    categoryId: string;
    images: FormImage[];
};

const MAX_IMAGES = 9;
const MAX_IMAGE_SIZE = 20 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function getProductImageUrl(key: string): string {
    const apiUrl = new URL(
        import.meta.env.VITE_API_BASE_URL || "/",
        window.location.origin,
    );
    const defaultUploadBase = new URL("/uploads/", apiUrl).href;
    const uploadBase = import.meta.env.VITE_PUBLIC_UPLOAD_URL || defaultUploadBase;

    return `${uploadBase.replace(/\/+$/, "")}/${key}`;
}

function buildInitialValues(
    product: SellerProductDetail,
    revision: SellerProductRevision | null,
): FormValues {
    const pending = revision?.status === "pending" ? revision.payload : undefined;

    const currentImages = product.images.map(({ key, url }) => ({ key, url }));
    const images = pending?.imageKeys === undefined
        ? currentImages
        : pending.imageKeys.map((key) => ({
            key,
            url: currentImages.find((image) => image.key === key)?.url
                ?? getProductImageUrl(key),
        }));

    return {
        name: pending?.name ?? product.name,
        description: pending?.description === undefined
            ? product.description ?? ""
            : pending.description ?? "",
        categoryId: pending?.categoryId ?? product.category.id,
        images,
    };
}

function buildRevisionPayload(
    values: FormValues,
    product: SellerProductDetail,
): SellerProductRevisionPayload {
    const payload: SellerProductRevisionPayload = {};

    const name = values.name.trim().normalize("NFC");
    if (name !== product.name.trim().normalize("NFC")) {
        if (name.length < 5 || name.length > 255) {
            throw new Error("Tên sản phẩm phải có từ 5 đến 255 ký tự.");
        }
        payload.name = name;
    }

    const description = values.description.trim().normalize("NFC");
    const currentDescription = (product.description ?? "").trim().normalize("NFC");

    if (description !== currentDescription) {
        if (description !== "" && (description.length < 20 || description.length > 5000)) {
            throw new Error("Mô tả phải có từ 20 đến 5000 ký tự, hoặc để trống để xóa.");
        }
        payload.description = description === "" ? null : description;
    }

    if (values.categoryId !== product.category.id) {
        if (!values.categoryId) {
            throw new Error("Hãy chọn danh mục lá.");
        }
        payload.categoryId = values.categoryId;
    }

    const imagesChanged = values.images.length !== product.images.length
        || values.images.some((image, index) => {
            const current = product.images[index];
            if (!current || image.key !== current.key) return true;
            return image.key === null && image.url !== current.url;
        });

    if (imagesChanged) {
        if (values.images.length < 1 || values.images.length > MAX_IMAGES) {
            throw new Error("Cần có từ 1 đến 9 ảnh chính.");
        }

        payload.imageKeys = values.images.map(({ key }) => {
            if (key === null) {
                throw new Error("Có ảnh cũ thiếu khóa lưu trữ. Hãy thay ảnh đó trước khi gửi.");
            }
            return key;
        });
    }

    return payload;
}

export default function SellerProductRevisionForm({ product, revision, onRevisionChange, onReload }: Props) {
    const [values, setValues] = useState(() => buildInitialValues(product, revision));
    const [changingCategory, setChangingCategory] = useState(false);

    const categoryId = values.categoryId;
    const currentCategoryId = product.category.id;

    const [categoryLookup, setCategoryLookup] = useState<{
        id: string;
        name: string | null;
    } | null>(null);

    const [busy, setBusy] = useState<"upload" | "save" | "withdraw" | null>(null);
    const busyRef = useRef(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [conflict, setConflict] = useState(false);

    const pending = revision?.status === "pending" ? revision : null;

    useEffect(() => {
        if (!categoryId || categoryId === currentCategoryId) return;

        let ignore = false;

        getCategoryById(categoryId)
            .then((category) => {
                if (!ignore) setCategoryLookup({ id: categoryId, name: category.name });
            })
            .catch(() => {
                if (!ignore) setCategoryLookup({ id: categoryId, name: null });
            });

        return () => { ignore = true; };
    }, [categoryId, currentCategoryId]);

    const categoryLabel = !categoryId
        ? "Chưa chọn danh mục"
        : categoryId === currentCategoryId
            ? product.category.name
            : categoryLookup?.id === categoryId
                ? categoryLookup.name ?? `Không tải được tên danh mục #${categoryId}`
                : "Đang tải tên danh mục…";


    async function handleUploadImages(event: ChangeEvent<HTMLInputElement>) {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";

        if (busyRef.current || conflict || files.length === 0) return;

        setError("");
        setNotice("");

        if (values.images.length + files.length > MAX_IMAGES) {
            setError("Mỗi sản phẩm chỉ được có tối đa 9 ảnh.");
            return;
        }

        const invalid = files.find(
            (file) => !IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_SIZE,
        );

        if (invalid) {
            setError(`Ảnh “${invalid.name}” phải là JPEG, PNG hoặc WebP, tối đa 20 MB.`);
            return;
        }

        busyRef.current = true;
        setBusy("upload");

        try {
            for (const file of files) {
                try {
                    const uploaded = await uploadSellerProductImage(file);
                    setValues((previous) => ({
                        ...previous,
                        images: [...previous.images, uploaded],
                    }));
                } catch (error) {
                    setError(getApiErrorMessage(error, `Không tải được ảnh “${file.name}”.`));
                    break;
                }
            }
        } finally {
            busyRef.current = false;
            setBusy(null);
        }
    }

    function showMutationError(error: unknown, fallback: string) {
        const isConflict = axios.isAxiosError<{ code?: string }>(error)
            && error.response?.status === 409
            && error.response.data?.code === "PRODUCT_REVISION_CONFLICT";

        if (isConflict) {
            setConflict(true);
            setError("Bản sửa đã thay đổi. Hãy tải lại và kiểm tra trước khi tiếp tục.");
            return;
        }

        setError(getApiErrorMessage(error, fallback));
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (busyRef.current || conflict) return;

        setError("");
        setNotice("");

        let payload: SellerProductRevisionPayload;
        try {
            payload = buildRevisionPayload(values, product);
        } catch (error) {
            setError(getApiErrorMessage(error, "Hãy kiểm tra lại thông tin sản phẩm."));
            return;
        }

        if (Object.keys(payload).length === 0) {
            setError(pending
                ? "Nội dung giống sản phẩm đang áp dụng. Bạn có thể rút bản sửa đang chờ."
                : "Hãy thay đổi ít nhất một thông tin trước khi gửi.");
            return;
        }

        busyRef.current = true;
        setBusy("save");

        try {
            const saved = await saveSellerProductRevision(product.id, {
                expected: pending ? { id: pending.id, version: pending.version } : null,
                payload,
            });

            onRevisionChange(saved);
            setNotice(pending ? "Đã cập nhật bản sửa đang chờ." : "Đã gửi bản sửa đi duyệt.");
        } catch (error) {
            showMutationError(error, "Không thể gửi bản sửa.");
        } finally {
            busyRef.current = false;
            setBusy(null);
        }
    }

    async function handleWithdraw() {
        if (!pending || busyRef.current || conflict) return;
        if (!window.confirm("Bạn muốn rút bản sửa đang chờ duyệt?")) return;

        setError("");
        setNotice("");
        busyRef.current = true;
        setBusy("withdraw");

        try {
            const withdrawn = await withdrawSellerProductRevision(product.id, {
                id: pending.id,
                version: pending.version,
            });

            setValues(buildInitialValues(product, withdrawn));
            setChangingCategory(false);
            onRevisionChange(withdrawn);
            setNotice("Đã rút bản sửa.");
        } catch (error) {
            showMutationError(error, "Không thể rút bản sửa.");
        } finally {
            busyRef.current = false;
            setBusy(null);
        }
    }

    return (
        <form noValidate onSubmit={handleSubmit} aria-busy={busy !== null}>
            {error && <p role="alert">{error}</p>}
            {notice && <p role="status">{notice}</p>}
            {busy === "upload" && <p role="status">Đang tải ảnh…</p>}

            {conflict && (
                <button
                    type="button"
                    onClick={() => {
                        if (window.confirm("Tải lại dữ liệu sẽ bỏ các thay đổi chưa gửi. Tiếp tục?")) {
                            onReload();
                        }
                    }}
                >
                    Tải lại bản sửa
                </button>
            )}

            <fieldset disabled={busy !== null || conflict}>
                <legend>Nội dung đề xuất</legend>

                <label>
                    Tên sản phẩm
                    <input
                        name="name"
                        value={values.name}
                        onChange={(event) => {
                            const name = event.currentTarget.value;
                            setValues((previous) => ({ ...previous, name }));
                        }}
                        required
                        minLength={5}
                        maxLength={255}
                    />
                </label>

                <label>
                    Mô tả
                    <textarea
                        name="description"
                        value={values.description}
                        onChange={(event) => {
                            const description = event.currentTarget.value;
                            setValues((previous) => ({ ...previous, description }));
                        }}
                        minLength={20}
                        maxLength={5000}
                    />
                </label>

                <div>
                    <p>Danh mục: {categoryLabel}</p>

                    {changingCategory ? (
                        <>
                            <SellerCategoryPicker
                                onSelectLeaf={(leafId) => {
                                    if (!leafId) return;
                                    setValues((previous) => ({ ...previous, categoryId: leafId }));
                                    setChangingCategory(false);
                                }}
                            />
                            <button type="button" onClick={() => setChangingCategory(false)}>
                                Hủy chọn danh mục
                            </button>
                        </>
                    ) : (
                        <button type="button" onClick={() => setChangingCategory(true)}>
                            Đổi danh mục
                        </button>
                    )}
                </div>

                <div>
                    <h2>Ảnh chính ({values.images.length}/9)</h2>
                    <label>
                        Thêm ảnh chính
                        <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            disabled={values.images.length >= MAX_IMAGES}
                            onChange={handleUploadImages}
                        />
                    </label>

                    {values.images.length === 0 && <p>Danh sách ảnh đang trống.</p>}

                    <ul>
                        {values.images.map((image, index) => (
                            <li key={image.key ?? `${image.url}-${index}`}>
                                <img
                                    src={image.url}
                                    alt={`Ảnh sản phẩm ${index + 1}`}
                                    width={88}
                                    height={88}
                                />
                                <button
                                    type="button"
                                    onClick={() => setValues((previous) => ({
                                        ...previous,
                                        images: previous.images.filter((_, position) => position !== index),
                                    }))}
                                >
                                    Bỏ ảnh {index + 1}
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>

                <button type="submit">
                    {busy === "save"
                        ? "Đang gửi…"
                        : pending
                            ? "Cập nhật bản đang chờ"
                            : "Gửi bản sửa"}
                </button>

                {pending && (
                    <button type="button" onClick={() => void handleWithdraw()}>
                        {busy === "withdraw" ? "Đang rút…" : "Rút bản sửa"}
                    </button>
                )}
            </fieldset>
        </form>
    );
}