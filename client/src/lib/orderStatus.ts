import type { BuyerOrderStatus } from "../types/buyerOrder";

export const STATUS_LABELS: Record<BuyerOrderStatus, string> = {
    pending_payment: "Chờ thanh toán",
    pending_confirm: "Chờ xác nhận",
    to_ship: "Chờ lấy hàng",
    shipping: "Đang giao hàng",
    delivered: "Đã giao",
    completed: "Hoàn thành",
    cancelled: "Đã hủy",
    return_refund: "Trả hàng / Hoàn tiền",
};