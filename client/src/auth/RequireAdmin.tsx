import { Link, Navigate, Outlet } from "react-router";
import { useAuth } from "./AuthContext";

export default function RequireAdmin() {
    const { session } = useAuth();

    if (!session) {
        return <Navigate to="/" replace />;
    }

    if (session.user.role !== "admin") {
        return (
            <section>
                <h1>Bạn không có quyền truy cập</h1>
                <p>Chức năng này chỉ dành cho quản trị viên.</p>
                <Link to="/">Về trang chủ</Link>
            </section>
        );
    }

    return <Outlet key={session.user.id} />;
}