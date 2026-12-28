import { Link, NavLink, Outlet } from "react-router";
import { useAuth } from "../../auth/AuthContext";
import "./SellerLayout.css";
import type { SellerShop, ShopStatus } from "../../types/shop";
import { useEffect, useState } from "react";
import { getMyShop } from "../../api/sellerApi";
import axios from "axios";
import { getApiErrorMessage } from "../../lib/api";

const shopStatusLabels: Record<ShopStatus, string> = {
    pending: "Chờ duyệt",
    active: "Đang hoạt động",
    suspended: "Tạm đình chỉ",
    closed: "Đã đóng",
}

export default function SellerLayout() {
    const { session } = useAuth();
    const userId = session?.user.id;

    const [shop, setShop] = useState<SellerShop | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [retryCount, setRetryCount] = useState(0);

    useEffect(() => {
        if (!userId) return;

        const controller = new AbortController();

        async function loadShop() {
            setLoading(true);
            setError(null);
            setShop(null);

            try {
                const data = await getMyShop(controller.signal);

                if (controller.signal.aborted) return;

                setShop(data.shop);
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    axios.isCancel(error)
                ) {
                    return;
                }

                setError(
                    getApiErrorMessage(
                        error,
                        "Không thể tải thông tin shop.",
                    ),
                );
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        void loadShop();

        return () => controller.abort();
    }, [retryCount, userId])

    return (
        <div className="seller-layout">
            <header className="seller-header">
                <div className="seller-header__brand">
                    <Link to="/" className="seller-header__logo">
                        MiQ
                    </Link>

                    <span>Kênh Người Bán</span>
                </div>

                <span className="seller-header__username">
                    {session?.user.username}
                </span>
            </header>

            <div className="seller-layout__body">
                <aside className="seller-sidebar">
                    <nav aria-label="Điều hướng kênh người bán">
                        <NavLink
                            to="/seller"
                            end
                            className="seller-sidebar__link"
                        >
                            Tổng quan
                        </NavLink>

                        <div className="seller-sidebar__group">
                            <h2>Quản lý đơn hàng</h2>

                            <NavLink
                                to="/seller/orders"
                                className="seller-sidebar__link"
                            >
                                Tất cả đơn hàng
                            </NavLink>
                            <NavLink
                                to="/seller/wallet"
                                className="seller-sidebar__link"
                            >
                                Ví của shop
                            </NavLink>
                        </div>
                        <div className="seller-sidebar__group">
                            <h2>Quản lý sản phẩm</h2>
                            <NavLink to="/seller/products" end className="seller-sidebar__link">
                                Tất cả sản phẩm
                            </NavLink>

                            <NavLink to="/seller/products/new" className="seller-sidebar__link">
                                Thêm sản phẩm
                            </NavLink>
                            <NavLink to="/seller/products/drafts" className="seller-sidebar__link">
                                Bản nháp sản phẩm
                            </NavLink>
                        </div>
                    </nav>
                </aside>

                <div className="seller-content">
                    {loading ? (
                        <p role="status">Đang tải thông tin shop...</p>
                    ) : error ? (
                        <section className="seller-panel">
                            <h1>Không thể tải shop</h1>

                            <p role="alert">{error}</p>

                            <button
                                type="button"
                                onClick={() =>
                                    setRetryCount((count) => count + 1)
                                }
                            >
                                Thử lại
                            </button>
                        </section>
                    ) : !shop ? (
                        <section className="seller-panel">
                            <h1>Bạn chưa có shop</h1>

                            <p>
                                Tài khoản này chưa sở hữu shop.
                                Bạn cần có shop để quản lý sản phẩm và đơn hàng.
                            </p>

                            <Link to="/">Về trang mua sắm</Link>
                        </section>
                    ) : (
                        <>
                            <div className="seller-shop-summary">
                                <strong>{shop.name}</strong>

                                <span>
                                    {shopStatusLabels[shop.status]}
                                </span>
                            </div>

                            <Outlet context={{ shop }} />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
