import { getSellerWallet, getSellerWalletSettlements } from "../../api/sellerApi";
import WalletOverview from "../../components/wallet/WalletOverview";

async function getSettlementHistory(page: number, signal: AbortSignal) {
    const { settlements, totalSettlements, pagination } = await getSellerWalletSettlements(page, signal);
    return {
        entries: settlements.map(({ id, orderCode, netAmount, settledAt }) => ({
            id,
            orderCode,
            amount: netAmount,
            createdAt: settledAt,
        })),
        total: totalSettlements,
        pagination,
    };
}

export default function SellerWalletPage() {
    return (
        <div className="seller-wallet-page">
            <WalletOverview
                pathname="/seller/wallet"
                title="Ví của shop"
                historyTitle="Lịch sử tất toán"
                countLabel="Tổng số lần tất toán"
                entryLabel="Tất toán đơn hàng"
                emptyMessage="Chưa có giao dịch tất toán."
                getBalance={getSellerWallet}
                getHistory={getSettlementHistory}
            />
        </div>
    );
}
