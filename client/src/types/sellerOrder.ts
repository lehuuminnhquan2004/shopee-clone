import type { OrderStatus, PaymentMethod } from "./checkout";
import type { ShipmentSummary } from "./shipment";

export type PreparationFilter = "unprocessed" | "processed";

//1 Dòng item trong order
export type SellerOrderItem = {
    id: string;
    productName: string;
    modelName: string | null;
    sku: string | null;
    imageUrl: string | null;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
};

//1 Order của shop
export type SellerOrder = {
    id: string;
    orderCode: string;
    status: OrderStatus;
    receiverName: string;
    totalAmount: string;
    createdAt: string;
    paymentMethod: PaymentMethod;
    items: SellerOrderItem[];
    shipment: ShipmentSummary | null;
};
export type SellerOrdersQuery = {
    page?: number;
    limit?: number;
    status?: OrderStatus;
    preparation?: PreparationFilter;
};

export type GetSellerOrdersResponse = {
    orders: SellerOrder[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
};

export type ConfirmSellerOrderResponse = {
    message: string;
    alreadyConfirmed: boolean;
    order: {
        id: string;
        orderCode: string;
        status: "to_ship";
        confirmedAt: string | null;
    };
};