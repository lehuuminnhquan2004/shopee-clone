import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { FiCornerUpLeft } from "react-icons/fi";
import Pagination from "../../products/Pagination";
import { getMyWallet, getMyWalletRefunds } from "../../../api/userApi";
import { getApiErrorMessage } from "../../../lib/api";
import { formatVnd } from "../../../lib/format";
import type { MyWalletRefundsReponse } from "../../../types/user";
import "./WalletPage.css";

const refundDateFormatter = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
});

export default function WalletPage() {
    const [searchParams] = useSearchParams();
    const rawPage = searchParams.get("page") ?? "1";
    const page = /^[1-9]\d{0,8}$/.test(rawPage) ? Number(rawPage) : 1;

    const [balanceResult, setBalanceResult] = useState<
        { balance: string } | { error: string } | null
    >(null);
    const [refundResult, setRefundResult] = useState<{
        page: number;
        data?: MyWalletRefundsReponse;
        error?: string;
    } | null>(null);

    useEffect(() => {
        const controller = new AbortController();

        async function loadBalance() {
            try {
                const data = await getMyWallet(controller.signal);
                if (!controller.signal.aborted) setBalanceResult(data);
            } catch (error) {
                if (controller.signal.aborted) return;
                setBalanceResult({ error: getApiErrorMessage(error, "Không thể tải số dư ví") });
            }
        }

        void loadBalance();
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const controller = new AbortController();

        async function loadRefunds() {
            try {
                const data = await getMyWalletRefunds(page, controller.signal);
                if (!controller.signal.aborted) setRefundResult({ page, data });
            } catch (error) {
                if (controller.signal.aborted) return;
                setRefundResult({
                    page,
                    error: getApiErrorMessage(error, "Không thể tải lịch sử hoàn tiền"),
                });
            }
        }

        void loadRefunds();
        return () => controller.abort();
    }, [page]);

    const currentRefunds = refundResult?.page === page ? refundResult : null;
    const history = currentRefunds?.data;
    const totalRefunds = refundResult?.data?.totalRefunds;

    return (
        <section className="wallet-page" aria-labelledby="wallet-title">
            <h1 id="wallet-title">Ví của tôi</h1>

            <div className="wallet-page__summary">
                <div>
                    <span>Số dư khả dụng</span>
                    {balanceResult === null ? (
                        <span role="status">Đang tải số dư…</span>
                    ) : "error" in balanceResult ? (
                        <span role="alert">{balanceResult.error}</span>
                    ) : (
                        <strong>{formatVnd(balanceResult.balance)}</strong>
                    )}
                </div>
                <div className="wallet-page__count">
                    <span>Tổng số lần hoàn tiền</span>
                    <strong>{totalRefunds ?? "—"}</strong>
                </div>
            </div>

            <section className="wallet-page__history" aria-labelledby="refund-history">
                <h2 id="refund-history">Lịch sử hoàn tiền</h2>

                {!currentRefunds && <p role="status">Đang tải lịch sử hoàn tiền…</p>}
                {currentRefunds?.error && <p role="alert">{currentRefunds.error}</p>}

                {history && (
                    <>
                        {history.refunds.length === 0 ? (
                            <p>Chưa có giao dịch hoàn tiền.</p>
                        ) : (
                            <ul className="wallet-page__list">
                                {history.refunds.map((refund) => (
                                    <li className="wallet-page__refund" key={refund.id}>
                                        <span className="wallet-page__icon" aria-hidden="true">
                                            <FiCornerUpLeft />
                                        </span>
                                        <div className="wallet-page__description">
                                            <strong>Hoàn tiền trả hàng</strong>
                                            <small>
                                                <span title={refund.orderCode}>
                                                    Đơn {refund.orderCode}
                                                </span>
                                                {" · "}
                                                <time dateTime={refund.createdAt}>
                                                    {refundDateFormatter.format(new Date(refund.createdAt))}
                                                </time>
                                            </small>
                                        </div>
                                        <strong className="wallet-page__amount">
                                            +{formatVnd(refund.amount)}
                                        </strong>
                                    </li>
                                ))}
                            </ul>
                        )}

                        <Pagination
                            page={history.pagination.page}
                            totalPages={history.pagination.totalPages}
                            getPageUrl={(nextPage) => `/account/wallet?page=${nextPage}`}
                            ariaLabel="Phân trang lịch sử hoàn tiền"
                        />
                    </>
                )}
            </section>
        </section>
    );
}
