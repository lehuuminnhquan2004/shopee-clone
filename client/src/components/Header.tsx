import { useEffect, useState } from 'react';
import { CartIcon } from './cart/CartIcon';
import './Header.css'
import { UserMenu } from './HeaderAuth/UserMenu';
import { getCartItems } from '../api/cartApi';
import { useAuth } from '../auth/AuthContext';
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { FiSearch } from "react-icons/fi"


function HeaderSearchForm({ initialQuery }: { initialQuery: string }) {
    const [value, setValue] = useState(initialQuery);
    const navigate = useNavigate();

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const query = value.trim();
        if (!query) return;

        const params = new URLSearchParams({ q: query });
        void navigate(`/search?${params.toString()}`);
    }

    return (
        <form className="header-search" role="search" onSubmit={handleSubmit}>
            <input
                className="search-input"
                type="search"
                placeholder="Tìm áo thun, điện thoại, loa bluetooth…"
                aria-label="Tìm kiếm sản phẩm"
                maxLength={300}
                value={value}
                onChange={(event) => setValue(event.target.value)}
            />

            <button type="submit" disabled={!value.trim()}>
                <FiSearch />
            </button>
        </form>
    );
}



export default function Header() {
    const { session } = useAuth();
    const userId = session?.user.id;

    const { pathname, search } = useLocation();
    const isAccountPage = pathname === "/account" || pathname.startsWith("/account/");
    const initialQuery = pathname === "/search"
        ? new URLSearchParams(search).get("q") ?? ""
        : "";

    const isCartPage = pathname.startsWith("/cart");

    // Ghi nhớ số lượng này thuộc tài khoản nào.
    const [cartCount, setCartCount] = useState<{
        userId: string;
        count: number;
    } | null>(null);

    // Đăng xuất hoặc đổi tài khoản thì không hiện số của người cũ.
    const countCart =
        userId && cartCount?.userId === userId
            ? cartCount.count
            : 0;

    useEffect(() => {
        // Chưa đăng nhập thì không gọi API giỏ hàng.
        if (!userId) return;

        let ignore = false;
        let latestRequest = 0;

        async function loadCountCart() {
            if (!userId) return;
            const requestId = ++latestRequest;

            try {
                const data = await getCartItems();

                // Chỉ nhận kết quả mới nhất của tài khoản hiện tại.
                if (ignore || requestId !== latestRequest) return;

                setCartCount({
                    userId,
                    count: data.summary.itemCount,
                });
            } catch (error) {
                if (ignore || requestId !== latestRequest) return;

                console.error("Không thể tải số lượng giỏ hàng:", error);
            }
        }

        function handleCartUpdated() {
            void loadCountCart();
        }

        // Lắng nghe thông báo từ nút thêm giỏ hàng.
        window.addEventListener("cart-updated", handleCartUpdated);

        // Tải lần đầu khi đăng nhập hoặc mở trang.
        void loadCountCart();

        return () => {
            ignore = true;
            window.removeEventListener(
                "cart-updated",
                handleCartUpdated,
            );
        };
    }, [userId]);
    return (
        <header className={`site-header${isAccountPage ? " site-header--account" : ""}`}>
            <UserMenu />
            <div className="container header-content">
                <h1 className="site-name"><Link to='/'>MiQ</Link></h1>
                {isCartPage && <h1 className='name-page'>| Giỏ hàng</h1>}
                <HeaderSearchForm key={initialQuery} initialQuery={initialQuery} />
                <CartIcon count={countCart} />
            </div>
        </header>
    );
}