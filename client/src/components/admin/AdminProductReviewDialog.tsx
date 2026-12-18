import { useEffect, useRef } from "react";
import type { PendingProduct } from "../../api/adminProductReviewApi";
import AdminProductReviewCardDetail from "./AdminProductReviewCardDetail";

type Props = {
    product: PendingProduct;
    busyId: string | null;
    error: string | null;
    onClose: () => void;
    onReview: (id: string, action: "approve" | "reject") => Promise<void>;
};

export default function AdminProductReviewDialog({
    product,
    busyId,
    error,
    onClose,
    onReview,
}: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        dialog.showModal();

        return () => {
            if (dialog.open) dialog.close();
        };
    }, []);

    return (
        <dialog
            ref={dialogRef}
            className="admin-product-review__dialog"
            aria-label={`Chi tiết ${product.name}`}
            onCancel={(event) => {
                event.preventDefault();
                if (busyId === null) onClose();
            }}
        >
            <div className="admin-product-review__dialog-header">
                <button
                    type="button"
                    autoFocus
                    disabled={busyId !== null}
                    onClick={onClose}
                >
                    Đóng
                </button>
            </div>

            <div className="admin-product-review__dialog-body">
                {error && <p role="alert">{error}</p>}
                <AdminProductReviewCardDetail
                    product={product}
                    busyId={busyId}
                    onReview={onReview}
                />
            </div>
        </dialog>
    );
}
