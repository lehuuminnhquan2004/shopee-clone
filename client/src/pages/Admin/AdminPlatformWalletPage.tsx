import { useState } from "react";
import { getPlatformRevenue, getPlatformRevenueHistory } from "../../api/adminPlatformWalletApi";
import PlatformSettlementDialog from "../../components/admin/PlatformSettlementDialog";
import WalletOverview from "../../components/wallet/WalletOverview";
import "./AdminPlatformWalletPage.css";

type PlatformSettlementEntry = Awaited<ReturnType<typeof loadRevenueHistory>>["entries"][number];

async function loadRevenueTotal(signal: AbortSignal) {
    const { totalRevenue } = await getPlatformRevenue(signal);
    return { balance: totalRevenue };
}

async function loadRevenueHistory(page: number, signal: AbortSignal) {
    const { settlements, total, pagination } = await getPlatformRevenueHistory(page, signal);
    return {
        entries: settlements.map((settlement) => ({
            id: settlement.id,
            orderCode: settlement.orderCode,
            details: settlement.shopName,
            amount: settlement.platformFee,
            createdAt: settlement.settledAt,
            grossAmount: settlement.grossAmount,
            netAmount: settlement.netAmount,
        })),
        total,
        pagination,
    };
}

export default function AdminPlatformWalletPage() {
    const [selectedEntry, setSelectedEntry] = useState<PlatformSettlementEntry | null>(null);

    return (
        <>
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
                renderEntryAction={(entry) => (
                    <button
                        type="button"
                        className="platform-settlement-link"
                        aria-label={`Xem chi tiết tất toán đơn ${entry.orderCode}`}
                        onClick={() => setSelectedEntry(entry)}
                    >
                        Xem chi tiết
                    </button>
                )}
            />

            {selectedEntry && (
                <PlatformSettlementDialog
                    key={selectedEntry.id}
                    entry={selectedEntry}
                    onClose={() => setSelectedEntry(null)}
                />
            )}
        </>
    );
}
