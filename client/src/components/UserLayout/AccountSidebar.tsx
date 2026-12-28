import { Link, NavLink, useNavigate } from "react-router";
import { useAuth } from "../../auth/AuthContext";
import './AccountSidebar.css'
import { FiArrowLeft, FiCreditCard, FiLogOut, FiMapPin, FiShoppingBag, FiUser } from "react-icons/fi";
import type { IconType } from "react-icons";
import { useState } from "react";
import { logout } from "../../api/authApi";
import { getApiErrorMessage } from "../../lib/api";


type MenuGroup = {
    label: string;
    items: { label: string; to: string; icon: IconType }[];
};

const MENU_GROUPS: MenuGroup[] = [
    {
        label: "Tài khoản",
        items: [
            { label: "Hồ sơ", to: "/account/profile", icon: FiUser },
            { label: "Địa chỉ", to: "/account/address", icon: FiMapPin },
        ],
    },
    {
        label: "Mua sắm và thanh toán",
        items: [
            { label: "Đơn mua", to: "/account/purchase", icon: FiShoppingBag },
            { label: "Ví của tôi", to: "/account/wallet", icon: FiCreditCard },
        ],
    },
];

export function AccountSidebar() {
    const navigate = useNavigate();
    const { session, setSession } = useAuth();
    const [logingout, setLogingout] = useState(false);
    const [logoutError, setLogoutError] = useState<string | null>(null);

    const user = session?.user

    const avatarUrl = user?.avatarUrl ?? undefined;

    async function handleLogout() {
        if (logingout) return;
        setLogingout(true)
        setLogoutError(null)

        try {
            await logout();
            setSession(null)
            navigate('/', { replace: true })
        } catch (error) {
            setLogoutError(getApiErrorMessage(error, 'lỗi không xác định'))
        } finally {
            setLogingout(false);
        }
    }
    return (
        <aside className="account-sidebar">
            <div className="account-sidebar__user">
                <Link
                    to="/"
                    className="account-sidebar__back"
                    aria-label="Về trang chủ"
                >
                    <FiArrowLeft size={20} aria-hidden="true" />
                </Link>
                <img
                    className="account-sidebar__avatar"
                    src={avatarUrl ?? "http://localhost:3000/uploads/avatars/avatar_default/avatar_default.png"}
                    alt=""
                />
                <div className="account-sidebar__info">
                    <strong className="account-sidebar__name">{user?.username ?? "Tài khoản"}</strong>
                    <NavLink to="/account/profile" className="account-sidebar__edit">
                        Sửa hồ sơ
                    </NavLink>
                </div>
            </div>

            <nav aria-label="Menu tài khoản">
                {MENU_GROUPS.map((group) => (
                    <div className="account-sidebar__section" key={group.label}>
                        <p className="account-sidebar__group">{group.label}</p>

                        <ul className="account-sidebar__list">
                            {group.items.map(({ label, to, icon: Icon }) => (
                                <li key={to}>
                                    <NavLink to={to} className="account-sidebar__link">
                                        <Icon className="account-sidebar__icon" aria-hidden="true" />
                                        <span>{label}</span>
                                    </NavLink>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </nav>

            <div className="account-sidebar__logout-area">
                <button
                    type="button"
                    className="account-sidebar__link account-sidebar__logout"
                    onClick={() => void handleLogout()}
                    disabled={logingout}
                >
                    <FiLogOut className="account-sidebar__icon" aria-hidden="true" />
                    <span>{logingout ? "Đang đăng xuất…" : "Đăng xuất"}</span>
                </button>

                {logoutError && <p role="alert">{logoutError}</p>}
            </div>

        </aside>
    );
}

