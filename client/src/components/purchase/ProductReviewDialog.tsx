import { useEffect, useRef, useState, type FormEvent } from "react";
import { FiImage, FiX } from "react-icons/fi";
import { createOrderItemReview } from "../../api/buyerOrderApi";
import { getApiErrorMessage } from "../../lib/api";
import type { BuyerOrderItem } from "../../types/buyerOrder";
import "./BuyerOrderActions.css";
import "./ProductReviewDialog.css";

type Props = {
    item: BuyerOrderItem;
    onClose: () => void;
    onSaved: () => void;
};

function ReviewImagePreview({ file }: { file: File }) {
    const imageRef = useRef<HTMLImageElement>(null);

    useEffect(() => {
        const image = imageRef.current;
        if (!image) return;

        const url = URL.createObjectURL(file);
        image.src = url;

        return () => URL.revokeObjectURL(url);
    }, [file]);

    return <img ref={imageRef} alt={file.name} />;
}

export default function ProductReviewDialog({ item, onClose, onSaved }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [images, setImages] = useState<File[]>([]);
    const [imageError, setImageError] = useState<string | null>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        dialog.showModal();

        return () => {
            if (dialog.open) dialog.close();
        };
    }, []);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (rating === 0 || saving || imageError !== null) return;

        setSaving(true);
        setError(null);

        try {
            await createOrderItemReview(item.id, rating, comment, images);
            onSaved();
        } catch (error) {
            setError(getApiErrorMessage(error, "Không thể gửi đánh giá."));
        } finally {
            setSaving(false);
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="product-review-dialog"
            aria-labelledby="product-review-title"
            onCancel={(event) => {
                event.preventDefault();
                if (!saving) onClose();
            }}
        >
            <h2 id="product-review-title">Đánh giá sản phẩm</h2>
            <p>{item.productName}</p>
            {item.modelName && <p>Phân loại: {item.modelName}</p>}

            <form onSubmit={handleSubmit}>
                <fieldset disabled={saving}>
                    <legend>Số sao</legend>

                    <div className="product-review-dialog__stars">
                        {[1, 2, 3, 4, 5].map((value) => (
                            <label key={value}>
                                <input
                                    type="radio"
                                    name="rating"
                                    value={value}
                                    checked={rating === value}
                                    onChange={() => setRating(value)}
                                    aria-label={`${value} sao`}
                                />
                                <span aria-hidden="true">
                                    {value <= rating ? "★" : "☆"}
                                </span>
                            </label>
                        ))}
                    </div>
                </fieldset>

                <label className="product-review-dialog__comment">
                    Bình luận (tùy chọn)
                    <textarea
                        rows={4}
                        maxLength={1000}
                        value={comment}
                        disabled={saving}
                        onChange={(event) => setComment(event.target.value)}
                    />
                </label>

                <label className="product-review-dialog__upload">
                    <input
                        className="product-review-dialog__file-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={saving}
                        onChange={(event) => {
                            const input = event.currentTarget;
                            const selected = Array.from(input.files ?? []);
                            input.value = "";

                            if (selected.length === 0) return;

                            if (selected.length > 3 || selected.some((file) => file.size > 5 * 1024 * 1024)) {
                                setImageError("Chọn tối đa 3 ảnh, mỗi ảnh không quá 5 MB.");
                                return;
                            }

                            setImageError(null);
                            setImages(selected);
                        }}
                    />
                    <span className="product-review-dialog__upload-content">
                        <FiImage size={22} aria-hidden="true" />
                        <span>
                            <strong>{images.length ? "Đổi ảnh đánh giá" : "Thêm ảnh đánh giá"}</strong>
                            <small>Tùy chọn · Tối đa 3 ảnh · 5 MB mỗi ảnh</small>
                        </span>
                    </span>
                </label>

                {imageError && (
                    <div className="product-review-dialog__upload-error">
                        <p role="alert">{imageError}</p>
                        <button
                            type="button"
                            className="purchase-order__action"
                            disabled={saving}
                            onClick={() => {
                                setImages([]);
                                setImageError(null);
                            }}
                        >
                            Bỏ ảnh và tiếp tục
                        </button>
                    </div>
                )}

                {images.length > 0 && (
                    <ul className="product-review-dialog__previews" aria-label="Ảnh đánh giá đã chọn">
                        {images.map((image, index) => (
                            <li
                                key={`${image.name}-${image.lastModified}-${index}`}
                                className="product-review-dialog__preview"
                            >
                                <ReviewImagePreview file={image} />
                                <button
                                    type="button"
                                    className="product-review-dialog__remove-image"
                                    disabled={saving}
                                    aria-label={`Xóa ảnh ${image.name}`}
                                    onClick={() => {
                                        setImages((current) => current.filter((_, i) => i !== index));
                                        setImageError(null);
                                    }}
                                >
                                    <FiX size={16} aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}

                {error && <p role="alert">{error}</p>}

                <div className="product-review-dialog__actions">
                    <button
                        type="button"
                        className="purchase-order__action"
                        onClick={onClose}
                        disabled={saving}
                    >
                        Hủy
                    </button>
                    <button
                        type="submit"
                        className="purchase-order__action purchase-order__action--primary"
                        disabled={rating === 0 || saving || imageError !== null}
                    >
                        {saving ? "Đang gửi…" : "Gửi đánh giá"}
                    </button>
                </div>
            </form>
        </dialog>
    );
}
