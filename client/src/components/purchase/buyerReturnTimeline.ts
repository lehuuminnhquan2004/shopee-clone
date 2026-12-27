import { formatVnd } from "../../lib/format";
import type { BuyerReturnRequestDetail } from "../../types/buyerOrder";

export type TimelineStep = {
    id: string;
    label: string;
    at: string;
    note?: string;
};


export function buildReturnTimeline(detail: BuyerReturnRequestDetail): TimelineStep[] {
    const steps: TimelineStep[] = [];
    const add = (id: string, label: string, at: string | null | undefined, note?: string) => {
        if (at) steps.push({ id, label, at, note });
    };

    const rejectedAtReview = detail.status === "rejected" && !detail.inspectedAt;
    const failedInspection = detail.status === "rejected" && !!detail.inspectedAt;
    const rejectNote = detail.rejectReason ? `Lý do: ${detail.rejectReason}` : undefined;

    add(
        "requested",
        detail.status === "requested" ? "Yêu cầu đang chờ xem xét" : "Đã gửi yêu cầu trả hàng",
        detail.requestedAt,
    );

    if (rejectedAtReview) {
        add("rejected", "Yêu cầu bị từ chối", detail.decidedAt, rejectNote);
        return steps;
    }

    // handoverDueAt chỉ được ghi khi duyệt
    if (detail.handoverDueAt) add("approved", "Đã duyệt yêu cầu", detail.decidedAt);

    if (detail.handoverMethod === "pickup") {
        add("in-transit", "Hàng đang về kho", detail.handedOverAt);
    }

    add(
        "received",
        detail.inspectedAt ? "Kho đã nhận hàng" : "Kho đã nhận, đang kiểm tra",
        detail.receivedAt,
    );

    if (detail.refund) {
        add(
            "refunded",
            "Đã hoàn tiền vào ví",
            detail.refund.createdAt,
            formatVnd(detail.refund.amount),
        );
    }

    if (failedInspection) {
        add("failed", "Hàng kiểm tra không đạt, sẽ được gửi lại bạn", detail.inspectedAt, rejectNote);

        const back = detail.shipments.find((s) => s.direction === "return_to_buyer");
        add("back-shipping", "Đang giao lại cho bạn", back?.pickedUpAt);
        add("back-delivered", "Đã giao lại cho bạn", back?.deliveredAt);
    }

    if (detail.status === "cancelled") {
        add("cancelled", "Yêu cầu đã hủy do quá hạn bàn giao", detail.cancelledAt);
    }

    return steps;
}