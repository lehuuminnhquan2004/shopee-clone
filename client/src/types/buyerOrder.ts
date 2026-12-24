export type BuyerOrderStatus =
    | "pending_payment"
    | "pending_confirm"
    | "to_ship"
    | "shipping"
    | "delivered"
    | "completed"
    | "cancelled"
    | "return_refund";

export type BuyerOrder = {
    id: string;
    orderCode: string;
    status: BuyerOrderStatus;
    shopName: string;
    totalAmount: string;
    createdAt: string;
    deliveredAt: string | null;
    completedAt: string | null;
    items: {
        id: string;
        productName: string;
        modelName: string | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: string;
        modelId: string | null;
        isReviewed: boolean;
        canReview: boolean;
    }[];
    canCancel:boolean;
};

export type BuyerOrdersResponse = {
    orders: BuyerOrder[];
    pagination: {
        page: number;
        limit: number;
        hasNextPage: boolean;
    };
};

export type BuyerOrderItem = BuyerOrder["items"][number];