import type { SellerOrderReturnDetail } from "../../types/sellerOrder";


type TimelineStep = {
    id: string;
    label: string;
    at: string;
    note?: string;
};

export function buildSellerReturnTimeline(detail: SellerOrderReturnDetail) {
    const { request, refund, returnToShopShipment } = detail;
    const steps: TimelineStep[] = [];

    function add(
        id: string,
        label: string,
        at: string | null | undefined,
        note?: string,
    ) {
        if (at) steps.push({ id, label, at, note });
    }

    add("requested", "Người mua gửi yêu cầu trả hàng", request.requestedAt);

    const rejectNote = request.rejectReason
        ? `Lý do: ${request.rejectReason}`
        : undefined;

    if (request.status === "rejected" && request.inspectedAt === null) {
        add("rejected", "Yêu cầu bị từ chối", request.decidedAt, rejectNote);
        return steps;
    }

    if (request.handoverDueAt) {
        add("approved", "Đã duyệt yêu cầu trả hàng", request.decidedAt);
    }

    if (request.handoverMethod === "pickup") {
        add("inbound", "Hàng đang về kho", request.handedOverAt);
    }

    add(
        "received",
        request.inspectedAt ? "Kho đã nhận hàng" : "Kho đã nhận hàng, đang kiểm tra",
        request.receivedAt,
    );

    if (request.status === "cancelled") {
        add("cancelled", "Yêu cầu đã hủy do quá hạn bàn giao", request.cancelledAt);
        return steps;
    }

    if (request.status === "rejected") {
        add(
            "inspection-failed",
            "Hàng kiểm tra không đạt, sẽ gửi lại người mua",
            request.inspectedAt,
            rejectNote,
        );
        return steps;
    }

    add("refunded", "Đã hoàn tiền cho người mua", refund?.createdAt);
    add("to-shop", "Đang trả hàng về shop", returnToShopShipment?.pickedUpAt);
    add("shop-received", "Đã giao lại cho shop", returnToShopShipment?.deliveredAt);

    return steps;
}