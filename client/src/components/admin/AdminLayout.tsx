import { Link, NavLink, Outlet } from "react-router";
import { useAuth } from "../../auth/AuthContext";
import "./AdminLayout.css";

export default function AdminLayout() {
    const { session } = useAuth();

    return (
        <div className="admin-layout">
            <header className="admin-layout__header">
                <Link to="/admin" className="admin-layout__brand">Kênh quản trị</Link>
                <div className="admin-layout__account">
                    <span>{session?.user.username}</span>
                    <Link to="/">Về trang chủ</Link>
                </div>
            </header>

            <div className="admin-layout__body">
                <aside className="admin-layout__sidebar">
                    <nav aria-label="Điều hướng quản trị">
                        <NavLink to="/admin/products/review">Duyệt sản phẩm</NavLink>
                        <NavLink to="/admin/products/revisions">Duyệt bản sửa sản phẩm</NavLink>
                        <NavLink to="/admin/simulated-shipping">Vận chuyển giả lập</NavLink>
                        <NavLink to="/admin/order-returns">Trả hàng / Hoàn tiền</NavLink>
                        <NavLink to="/admin/platform-wallet">Ví sàn</NavLink>
                    </nav>
                </aside>
                <div className="admin-layout__content">
                    <Outlet />
                </div>
            </div>
        </div>
    );
}
