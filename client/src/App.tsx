import Header from './components/Header'
import { Navigate, Routes, Route, useLocation } from 'react-router'
import { Link } from 'react-router'




import './App.css'
import HomePage from './pages/HomePage'
import ProductDetailPage from './pages/ProductDetailPage'
import CategoryPage from './pages/CategoryPage'
import { AuthPage } from './pages/AuthPage'
import RequireAuth from "./auth/RequireAuth";
import AccountPage from "./pages/UserPage";
import { CartPage } from './pages/CartPage'
import ProfilePage from './components/UserLayout/ProfilePage/ProfilePage'
import AddressPage from './components/UserLayout/AddressPage/AddressPage'
import CheckoutPage from './pages/CheckoutPage'
import SellerLayout from './components/seller/SellerLayout'
import SellerOrdersPage from './pages/Seller/SellerOrdersPage'
import SellerWalletPage from './pages/Seller/SellerWalletPage'
import RequireAdmin from './auth/RequireAdmin'
import SimulatedShippingPage from './pages/Admin/SimulatedShippingPage'
import PurchasePage from './components/UserLayout/PurchasePage/PurchasePage'
import WalletPage from './components/UserLayout/WalletPage/WalletPage'
import SellerCreateProductPage from './pages/Seller/SellerCreateProductPage'
import SellerDraftsPage from './pages/Seller/SellerDraftsPage'
import SellerEditDraftPage from './pages/Seller/SellerEditDraftPage'
import AdminProductReviewPage from './pages/Admin/AdminProductReviewPage'
import AdminLayout from './components/admin/AdminLayout'
import SearchResultsPage from './pages/SearchResultsPage'
import AdminOrderReturnsPage from './pages/Admin/AdminOrderReturnsPage'
import AdminPlatformWalletPage from './pages/Admin/AdminPlatformWalletPage'
import { SellerProductsPage } from './pages/Seller/SellerProductsPage'
import SellerProductDetailPage from './pages/Seller/SellerProductDetailPage'
import SellerEditProductPage from './pages/Seller/SellerEditProductPage'
import { AdminProductRevisionsPage } from './pages/Admin/AdminProductRevisionsPage'
import AdminProductRevisionDetailPage from './pages/Admin/AdminProductRevisionDetailPage'

function App() {

  const { pathname, search } = useLocation();
  const isAuthPage = ['/auth', '/auth/'].includes(pathname);
  const isSellerPage = pathname === "/seller" || pathname.startsWith("/seller/");
  const isAdminPage = pathname === "/admin" || pathname.startsWith("/admin/");


  const usesBuyerLayout = !isAuthPage && !isSellerPage && !isAdminPage;
  return (
    <>
      {usesBuyerLayout && <Header />}

      <main className={usesBuyerLayout ? "container page-content" : undefined}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/search" element={<SearchResultsPage />} />
          <Route path='/products/:productId' element={<ProductDetailPage />} />
          <Route path="/categories/:categoryId" element={<CategoryPage />} />
          <Route path='/auth' element={<AuthPage />} />
          <Route element={<RequireAuth />}>
            <Route path="/account" element={<AccountPage />}>
              <Route path="profile" element={<ProfilePage />} />
              <Route path="address" element={<AddressPage />} />
              <Route path="purchase" element={<PurchasePage />} />
              <Route path="wallet" element={<WalletPage />} />
            </Route>
            <Route path="/checkout" element={<CheckoutPage key={search} />} />
            <Route path="/cart" element={<CartPage />} />

            {/* //Trang cho người bán */}
            <Route path="/seller" element={<SellerLayout />}>
              <Route
                index
                element={
                  <section className="seller-panel">
                    <h1>Tổng quan</h1>
                    <p>Chào mừng bạn đến Kênh Người Bán.</p>
                  </section>
                }
              />

              <Route path="orders" element={<SellerOrdersPage />} />
              <Route path="wallet" element={<SellerWalletPage />} />
              <Route path="products/new" element={<SellerCreateProductPage />} />
              <Route path="products/drafts" element={<SellerDraftsPage />} />
              <Route path="products/drafts/:productId/edit" element={<SellerEditDraftPage />} />
              <Route path="products" element={<SellerProductsPage />} />
              <Route path="products/:productId" element={<SellerProductDetailPage />} />
              <Route path="products/:productId/edit" element={<SellerEditProductPage />} />
            </Route>

          </Route>
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/products/review" replace />} />
              <Route path="simulated-shipping" element={<SimulatedShippingPage />} />
              <Route path="products/review" element={<AdminProductReviewPage />} />
              <Route path="order-returns" element={<AdminOrderReturnsPage />} />
              <Route path="platform-wallet" element={<AdminPlatformWalletPage />} />
              <Route path="products/revisions" element={<AdminProductRevisionsPage />} />
              <Route path="products/revisions/:revisionId" element={<AdminProductRevisionDetailPage />} />
            </Route>
          </Route>
          <Route
            path="*"
            element={
              <section>
                <h2>Trang không tồn tại</h2>
                <Link to="/">Về trang chủ</Link>
              </section>
            }
          />
        </Routes>
      </main>


    </>

  )
}

export default App;
