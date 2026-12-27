import { api } from "../lib/api";

type PlatformRevenueResponse = {
    totalRevenue: string;
};

type PlatformRevenueHistoryResponse = {
    total: number;
    settlements: {
        id: string;
        orderCode: string;
        shopName: string;
        grossAmount: string;
        platformFee: string;
        netAmount: string;
        settledAt: string;
    }[];
    pagination: { page: number; totalPages: number };
};

export async function getPlatformRevenue(signal?: AbortSignal) {
    const { data } = await api.get<PlatformRevenueResponse>("/api/admin/platform-wallet", {
        signal,
        timeout: 10000,
    });
    return data;
}

export async function getPlatformRevenueHistory(page: number, signal?: AbortSignal) {
    const { data } = await api.get<PlatformRevenueHistoryResponse>("/api/admin/platform-wallet/settlements", {
        params: { page },
        signal,
        timeout: 10000,
    });
    return data;
}
