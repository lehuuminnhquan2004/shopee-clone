import { getPlatformRevenue, getPlatformRevenueHistory } from "../../api/adminPlatformWalletApi";
import WalletOverview from "../../components/wallet/WalletOverview";

async function loadRevenueTotal(signal: AbortSignal) {
    const { totalRevenue } = await getPlatformRevenue(signal);
    return { balance: totalRevenue };
}

async function loadRevenueHistory(page: number, signal: AbortSignal) {
    const { settlements, total, pagination } = await getPlatformRevenueHistory(page, signal);
    return {
        entries: settlements.map(({ id, orderCode, shopName, platformFee, settledAt }) => ({
            id,
            orderCode,
            details: shopName,
            amount: platformFee,
            createdAt: settledAt,
        })),
        total,
        pagination,
    };
}

export default function AdminPlatformWalletPage() {
    return (
        <WalletOverview
            pathname="/admin/platform-wallet"
            title="Ví sàn"
            balanceLabel="Tổng phí sàn đã thu"
            historyTitle="Lịch sử thu phí sàn"
            countLabel="Số đơn đã thu phí"
            entryLabel="Phí tất toán đơn hàng"
            emptyMessage="Chưa có khoản phí từ đơn tất toán."
            getBalance={loadRevenueTotal}
            getHistory={loadRevenueHistory}
        />
    );
}
