import { getMyWallet, getMyWalletRefunds } from "../../../api/userApi";
import WalletOverview from "../../wallet/WalletOverview";

async function getRefundHistory(page: number, signal: AbortSignal) {
    const { refunds, totalRefunds, pagination } = await getMyWalletRefunds(page, signal);
    return { entries: refunds, total: totalRefunds, pagination };
}

export default function WalletPage() {
    return (
        <WalletOverview
            pathname="/account/wallet"
            title="Ví của tôi"
            historyTitle="Lịch sử hoàn tiền"
            countLabel="Tổng số lần hoàn tiền"
            entryLabel="Hoàn tiền trả hàng"
            emptyMessage="Chưa có giao dịch hoàn tiền."
            getBalance={getMyWallet}
            getHistory={getRefundHistory}
        />
    );
}
