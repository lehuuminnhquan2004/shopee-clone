import { useEffect, useRef, useState, type FormEvent } from "react";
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

export default function ProductReviewDialog({ item, onClose, onSaved }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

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
        if (rating === 0 || saving) return;

        setSaving(true);
        setError(null);

        try {
            await createOrderItemReview(item.id, rating, comment);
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
                        disabled={rating === 0 || saving}
                    >
                        {saving ? "Đang gửi…" : "Gửi đánh giá"}
                    </button>
                </div>
            </form>
        </dialog>
    );
}
