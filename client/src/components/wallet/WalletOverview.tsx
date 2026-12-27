import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { FiCornerUpLeft } from "react-icons/fi";
import Pagination from "../products/Pagination";
import { getApiErrorMessage } from "../../lib/api";
import { formatVnd } from "../../lib/format";
import "./WalletPage.css";

const transactionDateFormatter = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
});

type WalletEntry = {
    id: string;
    orderCode: string;
    amount: string;
    createdAt: string;
    details?: string;
};

type WalletHistory<TEntry extends WalletEntry> = {
    total: number;
    entries: TEntry[];
    pagination: { page: number; totalPages: number };
};

type WalletOverviewProps<TEntry extends WalletEntry> = {
    pathname: string;
    title: string;
    balanceLabel?: string;
    historyTitle: string;
    countLabel: string;
    entryLabel: string;
    emptyMessage: string;
    getBalance: (signal: AbortSignal) => Promise<{ balance: string }>;
    getHistory: (page: number, signal: AbortSignal) => Promise<WalletHistory<TEntry>>;
    renderEntryAction?: (entry: TEntry) => ReactNode;
};

export default function WalletOverview<TEntry extends WalletEntry>({
    pathname, title, balanceLabel = "Số dư khả dụng", historyTitle,
    countLabel, entryLabel, emptyMessage, getBalance, getHistory,
    renderEntryAction,
}: WalletOverviewProps<TEntry>) {
    const [searchParams] = useSearchParams();
    const rawPage = searchParams.get("page") ?? "1";
    const page = /^[1-9]\d{0,8}$/.test(rawPage) ? Number(rawPage) : 1;

    const [balanceResult, setBalanceResult] = useState<
        { balance: string } | { error: string } | null
    >(null);
    const [historyResult, setHistoryResult] = useState<{
        page: number;
        data?: WalletHistory<TEntry>;
        error?: string;
    } | null>(null);

    useEffect(() => {
        const controller = new AbortController();

        async function loadBalance() {
            try {
                const data = await getBalance(controller.signal);
                if (!controller.signal.aborted) setBalanceResult(data);
            } catch (error) {
                if (controller.signal.aborted) return;
                setBalanceResult({ error: getApiErrorMessage(error, `Không thể tải ${balanceLabel.toLowerCase()}`) });
            }
        }

        void loadBalance();
        return () => controller.abort();
    }, [balanceLabel, getBalance]);

    useEffect(() => {
        const controller = new AbortController();

        async function loadHistory() {
            try {
                const data = await getHistory(page, controller.signal);
                if (!controller.signal.aborted) setHistoryResult({ page, data });
            } catch (error) {
                if (controller.signal.aborted) return;
                setHistoryResult({
                    page,
                    error: getApiErrorMessage(error, `Không thể tải ${historyTitle.toLowerCase()}`),
                });
            }
        }

        void loadHistory();
        return () => controller.abort();
    }, [getHistory, historyTitle, page]);

    const currentHistory = historyResult?.page === page ? historyResult : null;
    const history = currentHistory?.data;
    const total = historyResult?.data?.total;

    return (
        <section className="wallet-page" aria-labelledby="wallet-title">
            <h1 id="wallet-title">{title}</h1>

            <div className="wallet-page__summary">
                <div>
                    <span>{balanceLabel}</span>
                    {balanceResult === null ? (
                        <span role="status">Đang tải…</span>
                    ) : "error" in balanceResult ? (
                        <span role="alert">{balanceResult.error}</span>
                    ) : (
                        <strong>{formatVnd(balanceResult.balance)}</strong>
                    )}
                </div>
                <div className="wallet-page__count">
                    <span>{countLabel}</span>
                    <strong>{total ?? "—"}</strong>
                </div>
            </div>

            <section className="wallet-page__history" aria-labelledby="wallet-history">
                <h2 id="wallet-history">{historyTitle}</h2>

                {!currentHistory && <p role="status">Đang tải {historyTitle.toLowerCase()}…</p>}
                {currentHistory?.error && <p role="alert">{currentHistory.error}</p>}

                {history && (
                    <>
                        {history.entries.length === 0 ? (
                            <p>{emptyMessage}</p>
                        ) : (
                            <ul className="wallet-page__list">
                                {history.entries.map((entry) => (
                                    <li className="wallet-page__entry" key={entry.id}>
                                        <span className="wallet-page__icon" aria-hidden="true">
                                            <FiCornerUpLeft />
                                        </span>
                                        <div className="wallet-page__description">
                                            <strong>{entryLabel}</strong>
                                            <small>
                                                <span title={entry.orderCode}>
                                                    Đơn {entry.orderCode}
                                                </span>
                                                {entry.details && ` · ${entry.details}`}
                                                {" · "}
                                                <time dateTime={entry.createdAt}>
                                                    {transactionDateFormatter.format(new Date(entry.createdAt))}
                                                </time>
                                            </small>

                                            {renderEntryAction && (
                                                <div className="wallet-page__entry-action">
                                                    {renderEntryAction(entry)}
                                                </div>
                                            )}
                                        </div>
                                        <strong className="wallet-page__amount">
                                            +{formatVnd(entry.amount)}
                                        </strong>
                                    </li>
                                ))}
                            </ul>
                        )}

                        <Pagination
                            page={history.pagination.page}
                            totalPages={history.pagination.totalPages}
                            getPageUrl={(nextPage) => `${pathname}?page=${nextPage}`}
                            ariaLabel={`Phân trang ${historyTitle.toLowerCase()}`}
                        />
                    </>
                )}
            </section>
        </section>
    );
}
