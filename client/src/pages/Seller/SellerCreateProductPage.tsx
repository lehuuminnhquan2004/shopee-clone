import { useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Link, useNavigate, useOutletContext } from "react-router";
import {
    createSellerProduct,
    updateSellerDraft,
    uploadSellerProductImage,
} from "../../api/sellerProductApi";
import type {
    CreateSellerProductPayload,
    SellerDraft,
    UploadedProductImage,
} from "../../api/sellerProductApi";
import { getApiErrorMessage } from "../../lib/api";
import SellerCategoryPicker from "../../components/seller/SellerCategoryPicker";
import type { SellerShop } from "../../types/shop";
import { buildVariantRows, parseTierDrafts } from "./sellerProductVariants";
import type { TierDraft } from "./sellerProductVariants";
import "./SellerCreateProductPage.css";

const MAX_IMAGES = 9;
const MAX_IMAGE_SIZE = 20 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function getOptionImageId(label: string) {
    return JSON.stringify(label.normalize("NFC").toLowerCase());
}

const packageFields = [
    { name: "weightGram", label: "Cân nặng (g)", min: 1, max: 50_000, step: 1 },
    { name: "lengthCm", label: "Chiều dài (cm)", min: 0.1, max: 300, step: 0.1 },
    { name: "widthCm", label: "Chiều rộng (cm)", min: 0.1, max: 300, step: 0.1 },
    { name: "heightCm", label: "Chiều cao (cm)", min: 0.1, max: 300, step: 0.1 },
] as const;
type VariantDraft = {
    price: string;
    stock: string;
    sku: string;
    gtin: string;
};

const EMPTY_VARIANT: VariantDraft = {
    price: "",
    stock: "",
    sku: "",
    gtin: "",
};
export function SellerProductForm({ draft }: { draft?: SellerDraft }) {
    const { shop } = useOutletContext<{ shop: SellerShop }>();
    const active = shop.status === "active";

    const navigate = useNavigate();
    const [categoryId, setCategoryId] = useState(draft?.categoryId ?? "");
    const [changingCategory, setChangingCategory] = useState(!draft);
    const [images, setImages] = useState<UploadedProductImage[]>(draft?.images ?? []);
    const [optionImages, setOptionImages] = useState<Record<string, UploadedProductImage>>(() =>
        Object.fromEntries((draft?.tiers[0]?.options ?? []).flatMap((option) =>
            option.image ? [[getOptionImageId(option.value), option.image]] : [],
        )),
    );
    const [tierDrafts, setTierDrafts] = useState<TierDraft[]>(() =>
        (draft?.tiers ?? []).map((tier) => ({
            name: tier.name,
            optionsText: tier.options.map((option) => option.value).join("\n"),
        })),
    );
    const [busy, setBusy] = useState<"upload" | "save" | null>(null);
    const [error, setError] = useState<string | null>(null);
    const busyRef = useRef(false);
    const [savedVariants] = useState(() => {
        const originalTiers = (draft?.tiers ?? []).map((tier) => ({
            name: tier.name,
            options: tier.options.map((option) => option.value),
        }));
        const rows = buildVariantRows(originalTiers);
        const keysByIndexes = new Map(rows.map((row) => [row.optionIndexes.join("-"), row.key]));
        return Object.fromEntries<VariantDraft>((draft?.models ?? []).flatMap((model) => {
            const key = keysByIndexes.get(model.optionIndexes.join("-"));
            return key === undefined ? [] : [[key, {
                price: model.price, stock: model.stock, sku: model.sku, gtin: model.gtin,
            }]];
        }));
    });
    const [variantDrafts, setVariantDrafts] = useState<Record<string, VariantDraft>>(savedVariants);

    const tiers = parseTierDrafts(tierDrafts);
    const combinationCount = tiers.reduce(
        (count, tier) => count * tier.options.length,
        1,
    );

    const keepSavedCombinations = draft !== undefined && Object.keys(savedVariants).length > 0 &&
        JSON.stringify(tiers.map((tier) => tier.options)) ===
        JSON.stringify(draft.tiers.map((tier) => tier.options.map((option) => option.value)));
    const tiersValid =
        tiers.every((tier) => {
            const normalizedOptions = tier.options.map((option) =>
                option.normalize("NFC").toLowerCase(),
            );

            return (
                tier.name.length > 0 &&
                tier.options.length >= 1 &&
                tier.options.length <= 20 &&
                new Set(normalizedOptions).size === normalizedOptions.length
            );
        }) && (keepSavedCombinations || combinationCount <= 100);

    const rows = tiersValid ? buildVariantRows(tiers)
        .filter((row) => !keepSavedCombinations || Object.hasOwn(savedVariants, row.key)) : [];

    function updateVariant(
        key: string,
        field: keyof VariantDraft,
        value: string,
    ) {
        setVariantDrafts((current) => ({
            ...current,
            [key]: {
                ...(current[key] ?? EMPTY_VARIANT),
                [field]: value,
            },
        }));
    }

    function updateTier(index: number, changes: Partial<TierDraft>) {
        setTierDrafts((current) =>
            current.map((tier, tierIndex) =>
                index === tierIndex ? { ...tier, ...changes } : tier,
            ),
        );
    }

    async function handleImages(event: ChangeEvent<HTMLInputElement>, optionId?: string) {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";

        if (busyRef.current || files.length === 0) return;

        setError(null);

        if (optionId !== undefined && files.length !== 1) {
            setError("Chỉ chọn một ảnh cho mỗi lựa chọn phân loại.");
            return;
        }

        if (optionId === undefined && images.length + files.length > MAX_IMAGES) {
            setError("Mỗi sản phẩm chỉ được có tối đa 9 ảnh.");
            return;
        }

        const invalidFile = files.find(
            (file) => !IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_SIZE,
        );

        if (invalidFile) {
            setError(`“${invalidFile.name}” phải là ảnh JPEG, PNG hoặc WebP tối đa 20 MB.`);
            return;
        }

        busyRef.current = true;
        setBusy("upload");

        try {
            for (const file of files) {
                try {
                    const uploaded = await uploadSellerProductImage(file);
                    if (optionId === undefined) {
                        setImages((current) => [...current, uploaded]);
                    } else {
                        setOptionImages((current) => ({ ...current, [optionId]: uploaded }));
                    }
                } catch (err) {
                    setError(
                        `Không tải được “${file.name}”. ` +
                        getApiErrorMessage(err, "Vui lòng thử lại."),
                    );
                    break;
                }
            }
        } finally {
            busyRef.current = false;
            setBusy(null);
        }
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busyRef.current) return;

        setError(null);

        if (!categoryId) {
            setError("Vui lòng chọn đến danh mục cuối cùng.");
            return;
        }

        if (images.length === 0) {
            setError("Vui lòng tải lên ít nhất một ảnh sản phẩm.");
            return;
        }

        if (!tiersValid) {
            setError("Kiểm tra tên nhóm, lựa chọn và giới hạn 100 biến thể.");
            return;
        }

        const form = event.currentTarget;
        const fields = new FormData(form);
        const text = (name: string) => String(fields.get(name) ?? "").trim();
        const number = (name: string) => {
            const value = text(name);
            return value === "" ? NaN : Number(value);
        };

        const payload: CreateSellerProductPayload = {
            categoryId,
            name: text("name"),
            description: text("description"),
            conditionType: text("conditionType") === "used" ? "used" : "new",
            weightGram: number("weightGram"),
            lengthCm: number("lengthCm"),
            widthCm: number("widthCm"),
            heightCm: number("heightCm"),
            imageKeys: images.map((image) => image.key),
            tiers: tiers.map((tier, index) => {
                if (index !== 0) return tier;

                const optionImageKeys = tier.options.map(
                    (option) => optionImages[getOptionImageId(option)]?.key ?? null,
                );

                return { ...tier, optionImageKeys };
            }),
            models: rows.map((row) => {
                const draft = variantDrafts[row.key] ?? EMPTY_VARIANT;

                return {
                    optionIndexes: row.optionIndexes,
                    sku: draft.sku.trim() || null,
                    gtin: draft.gtin.trim() || null,
                    price: draft.price === "" ? NaN : Number(draft.price),
                    stock: draft.stock === "" ? NaN : Number(draft.stock),
                };
            }),
        };

        busyRef.current = true;
        setBusy("save");

        try {
            if (draft) {
                await updateSellerDraft(draft.id, draft.updatedAt, payload);
            } else {
                await createSellerProduct(payload);
            }
            void navigate("/seller/products/drafts", {
                replace: true,
                state: { message: draft ? "Đã cập nhật bản nháp." : "Đã lưu bản nháp." },
            });
        } catch (err) {
            setError(getApiErrorMessage(err, "Không thể lưu bản nháp."));
        } finally {
            busyRef.current = false;
            setBusy(null);
        }
    }

    if (!active) {
        return <p>Shop cần đang hoạt động để thêm sản phẩm.</p>;
    }

    return (
        <section className="seller-panel seller-create-product">
            <h1>{draft ? "Sửa bản nháp" : "Thêm sản phẩm"}</h1>
            {draft && <Link to="/seller/products/drafts">Về danh sách bản nháp</Link>}

            {error && <p role="alert">{error}</p>}

            <form onSubmit={handleSubmit}>
                <fieldset disabled={busy !== null}>
                    <legend>Thông tin sản phẩm</legend>

                    <p>
                        <label>
                            Tên sản phẩm
                            <input name="name" defaultValue={draft?.name} required minLength={5} maxLength={255} />
                        </label>
                    </p>

                    {changingCategory ? (
                        <>
                            <SellerCategoryPicker onSelectLeaf={setCategoryId} />
                            {draft && (
                                <button type="button" onClick={() => {
                                    setCategoryId(draft.categoryId);
                                    setChangingCategory(false);
                                }}>
                                    Giữ danh mục cũ
                                </button>
                            )}
                        </>
                    ) : (
                        <p>
                            Danh mục: {draft?.categoryName}{" "}
                            <button type="button" onClick={() => {
                                setCategoryId("");
                                setChangingCategory(true);
                            }}>
                                Đổi danh mục
                            </button>
                        </p>
                    )}

                    <p>
                        <label>
                            Tình trạng
                            <select name="conditionType" defaultValue={draft?.conditionType ?? "new"}>
                                <option value="new">Mới</option>
                                <option value="used">Đã sử dụng</option>
                            </select>
                        </label>
                    </p>

                    <p>
                        <label>
                            Mô tả
                            <textarea name="description" defaultValue={draft?.description ?? ""} required minLength={20} maxLength={5_000} />
                        </label>
                    </p>

                    <h2>Ảnh sản phẩm</h2>
                    <label>
                        Chọn ảnh ({images.length}/9)
                        <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            disabled={images.length >= MAX_IMAGES}
                            onChange={(event) => void handleImages(event)}
                        />
                    </label>

                    <ul>
                        {images.map((image, index) => (
                            <li key={image.key}>
                                <img src={image.url} alt={`Ảnh sản phẩm ${index + 1}`} width={96} />
                                <button
                                    type="button"
                                    onClick={() => setImages((current) =>
                                        current.filter((item) => item.key !== image.key),
                                    )}
                                >
                                    Bỏ ảnh {index + 1}
                                </button>
                            </li>
                        ))}
                    </ul>

                    <h2>Thông tin đóng gói</h2>
                    {packageFields.map(({ name, label, ...limits }) => (
                        <p key={name}>
                            <label>
                                {label}
                                <input name={name} type="number" defaultValue={draft?.[name] ?? ""} required {...limits} />
                            </label>
                        </p>
                    ))}

                    <h2>Phân loại và tồn kho</h2>
                    {tierDrafts.map((tier, index) => (
                        <fieldset key={index}>
                            <legend>Nhóm phân loại {index + 1}</legend>
                            <label>
                                Tên nhóm
                                <input
                                    value={tier.name}
                                    maxLength={30}
                                    required
                                    onChange={(event) => updateTier(index, { name: event.target.value })}
                                />
                            </label>
                            <label>
                                Lựa chọn, mỗi dòng một giá trị
                                <textarea
                                    value={tier.optionsText}
                                    required
                                    onChange={(event) => updateTier(index, {
                                        optionsText: event.target.value,
                                    })}
                                />
                            </label>
                            {index === 0 && tiersValid && (
                                <ul className="seller-create-product__images">
                                    {tiers[0]?.options.map((option) => {
                                        const optionId = getOptionImageId(option);
                                        const image = optionImages[optionId];

                                        return (
                                            <li key={optionId} className="seller-create-product__option-image">
                                                <label>
                                                    Ảnh cho {option}
                                                    <input
                                                        type="file"
                                                        accept="image/jpeg,image/png,image/webp"
                                                        onChange={(event) => void handleImages(event, optionId)}
                                                    />
                                                </label>
                                                {image && (
                                                    <>
                                                        <img src={image.url} alt={`Ảnh phân loại ${option}`} />
                                                        <button
                                                            type="button"
                                                            onClick={() => setOptionImages((current) => {
                                                                const next = { ...current };
                                                                delete next[optionId];
                                                                return next;
                                                            })}
                                                        >
                                                            Bỏ ảnh {option}
                                                        </button>
                                                    </>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </fieldset>
                    ))}

                    {tierDrafts.length < 2 && (
                        <button
                            type="button"
                            onClick={() => setTierDrafts((current) => [
                                ...current,
                                { name: "", optionsText: "" },
                            ])}
                        >
                            Thêm nhóm phân loại
                        </button>
                    )}

                    {tierDrafts.length > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                if (tierDrafts.length === 1) setOptionImages({});
                                setTierDrafts((current) => current.slice(0, -1));
                            }}
                        >
                            Bỏ nhóm cuối
                        </button>
                    )}

                    {rows.length === 0 && (
                        <p>Mỗi nhóm cần tên và 1–20 lựa chọn. Tối đa 100 tổ hợp.</p>
                    )}

                    <div>
                        {rows.map((row) => {
                            const draft = variantDrafts[row.key] ?? EMPTY_VARIANT;

                            return (
                                <fieldset key={row.key}>
                                    <legend>{row.label}</legend>

                                    <label>
                                        Giá (₫)
                                        <input
                                            type="number"
                                            min={1_000}
                                            max={100_000_000}
                                            step={1}
                                            required
                                            value={draft.price}
                                            onChange={(event) =>
                                                updateVariant(row.key, "price", event.target.value)
                                            }
                                        />
                                    </label>

                                    <label>
                                        Tồn kho
                                        <input
                                            type="number"
                                            min={0}
                                            max={100_000}
                                            step={1}
                                            required
                                            value={draft.stock}
                                            onChange={(event) =>
                                                updateVariant(row.key, "stock", event.target.value)
                                            }
                                        />
                                    </label>

                                    <label>
                                        SKU
                                        <input
                                            maxLength={100}
                                            value={draft.sku}
                                            onChange={(event) =>
                                                updateVariant(row.key, "sku", event.target.value)
                                            }
                                        />
                                    </label>

                                    <label>
                                        GTIN
                                        <input
                                            inputMode="numeric"
                                            maxLength={14}
                                            value={draft.gtin}
                                            onChange={(event) =>
                                                updateVariant(row.key, "gtin", event.target.value)
                                            }
                                        />
                                    </label>
                                </fieldset>
                            );
                        })}
                    </div>
                </fieldset>

                {busy === "upload" && <p role="status">Đang tải ảnh…</p>}

                <button
                    type="submit"
                    disabled={busy !== null || !categoryId || images.length === 0 || rows.length === 0}
                >
                    {busy === "save" ? "Đang lưu…" : "Lưu bản nháp"}
                </button>
            </form>
        </section>
    );
}

export default function SellerCreateProductPage() {
    return <SellerProductForm />;
}
