export type SellerWalletResponse = {
    balance: string;
};

export type SellerWalletSettlementsResponse = {
    totalSettlements: number;
    settlements: {
        id: string;
        orderCode: string;
        grossAmount: string;
        platformFee: string;
        netAmount: string;
        source: "buyer" | "system";
        settledAt: string;
    }[];
    pagination: { page: number; totalPages: number };
};
