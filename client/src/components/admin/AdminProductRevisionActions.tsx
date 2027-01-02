import { useRef, useState } from "react";
import { reviewAdminProductRevision, type AdminProductRevisionDetail, type AdminRevisionDecision } from "../../api/adminProductRevisionApi";
import axios from "axios";
import { getApiErrorMessage } from "../../lib/api";
import { Link } from "react-router";

type Props = {
    detail: AdminProductRevisionDetail;
    search: string;
    onReload: () => void;
};
export default function AdminProductRevisionActions({
    detail,
    search,
    onReload,
}: Props) {
    const [showRejectForm, setShowRejectForm] = useState(false);
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
    const [error, setError] = useState("");
    const [stale, setStale] = useState(false);
    const [notice, setNotice] = useState("");
    const busyRef = useRef(false);

    //Handle cho cả duyệt và từ chối
    async function handleDecision(action: "approve" | "reject") {
        if (busyRef.current || stale || notice) return;

        const trimmedReason = reason.trim().normalize("NFC");

        if (action === "reject" &&
            (trimmedReason.length < 1 || trimmedReason.length > 500)) {
            setError("Lý do từ chối phải có từ 1 đến 500 ký tự.");
            return;
        }

        if (action === "approve" &&
            !window.confirm("Duyệt và áp dụng phiên bản đang xem?")) {
            return;
        }

        const decision: AdminRevisionDecision = action === "approve"
            ? { action }
            : { action, reason: trimmedReason };

        busyRef.current = true;
        setBusy(action);
        setError("");

        try {
            await reviewAdminProductRevision(
                detail.revisionId,
                detail.version,
                decision,
            );

            setShowRejectForm(false);
            setReason("");
            setNotice(action === "approve"
                ? "Đã duyệt bản sửa."
                : "Đã từ chối bản sửa.");
        } catch (error: unknown) {
            const response = axios.isAxiosError<{ code?: string }>(error)
                ? error.response
                : undefined;

            if (
                response?.status === 409 &&
                response.data?.code === "PRODUCT_REVISION_CONFLICT"
            ) {
                setStale(true);
                setError("Bản sửa đã thay đổi hoặc đã được xử lý. Hãy tải lại để kiểm tra.");
            } else {
                setError(getApiErrorMessage(error, "Không thể xử lý bản sửa."));
            }
        } finally {
            busyRef.current = false;
            setBusy(null);
        }
    }


    if (notice) {
        return (
            <section>
                <p role="status">{notice}</p>
                <Link to={{ pathname: "/admin/products/revisions", search }}>
                    Về danh sách chờ duyệt
                </Link>
            </section>
        );
    }

    const disabled = busy !== null || stale;

    return (
        <section aria-label="Xử lý bản sửa">
            {error && <p role="alert">{error}</p>}

            {busy && <p role="status">Đang xử lý bản sửa…</p>}

            {stale && (
                <button type="button" onClick={onReload}>
                    Tải lại bản sửa
                </button>
            )}

            {!showRejectForm ? (
                <div>
                    <button
                        type="button"
                        disabled={disabled}
                        onClick={() => void handleDecision("approve")}
                    >
                        Duyệt
                    </button>

                    <button
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                            setError("");
                            setShowRejectForm(true);
                        }}
                    >
                        Từ chối
                    </button>
                </div>
            ) : (
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        void handleDecision("reject");
                    }}
                >
                    <fieldset disabled={disabled}>
                        <legend>Từ chối bản sửa</legend>

                        <label>
                            Lý do từ chối
                            <textarea
                                value={reason}
                                onChange={(event) => setReason(event.currentTarget.value)}
                                required
                                maxLength={500}
                                rows={4}
                            />
                        </label>

                        <button
                            type="button"
                            onClick={() => {
                                setShowRejectForm(false);
                                setReason("");
                                setError("");
                            }}
                        >
                            Hủy
                        </button>

                        <button type="submit">Xác nhận từ chối</button>
                    </fieldset>
                </form>
            )}
        </section>
    );
}