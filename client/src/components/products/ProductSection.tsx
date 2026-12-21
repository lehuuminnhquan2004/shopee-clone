import { useEffect, useState } from 'react'
import type { ProductCardData } from '../../types/product'
import { getProducts, getCategoryProducts } from '../../api/productsApi'
import { getApiErrorMessage } from '../../lib/api'
import ProductCard from './ProductCard'
import './ProductSection.css'
import Pagination from './Pagination'


export type ProductSort =
  | "newest"
  | "best_selling"
  | "price_asc"
  | "price_desc";

type ProductSectionProps = {
  searchTerm?: string;
  categoryId?: string;
  sort?: ProductSort;
  minPrice?: string;
  maxPrice?: string;
  minRating?: string;
  pagination?: {
    page: number;
    pageSize: number;
    getPageUrl: (page: number) => string;
  };
};

export default function ProductSection({
  searchTerm = '',
  categoryId,
  sort = "newest",
  minPrice,
  maxPrice,
  minRating,
  pagination,
}: ProductSectionProps) {
  const [products, setProducts] = useState<ProductCardData[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [retryCount, setRetryCount] = useState(0)

  const keyword = searchTerm.trim().toLowerCase()
  const filteredProducts = products.filter((product) =>
    product.name.trim().toLowerCase().includes(keyword),
  )
  const displayedProducts = [...filteredProducts];

  if (sort === "best_selling") {
    displayedProducts.sort((a, b) => b.soldCount - a.soldCount);
  } else if (sort === "price_asc" || sort === "price_desc") {
    displayedProducts.sort((a, b) => {
      const left = BigInt(a.minPrice);
      const right = BigInt(b.minPrice);
      const comparison = left < right ? -1 : left > right ? 1 : 0;

      return sort === "price_asc" ? comparison : -comparison;
    });
  }


  const totalPages = pagination
    ? Math.ceil(displayedProducts.length / pagination.pageSize)
    : 0;

  const startIndex = pagination
    ? (pagination.page - 1) * pagination.pageSize
    : 0;

  const pageProducts = pagination
    ? displayedProducts.slice(startIndex, startIndex + pagination.pageSize)
    : displayedProducts;

  useEffect(() => {
    const controller = new AbortController()

    async function fetchProducts() {
      setLoading(true)
      setError(null)

      try {
        const data = categoryId
          ? await getCategoryProducts(categoryId, { minPrice, maxPrice, minRating }, controller.signal)
          : await getProducts()
        if (!controller.signal.aborted) {
          setProducts(data)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error(err)
          setError(getApiErrorMessage(err, 'Không lấy được sản phẩm'))
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    fetchProducts()
    return () => controller.abort()
  }, [categoryId, minPrice, maxPrice, minRating, retryCount])

  return (
    <section className="product-section">
      {loading && <p>Đang tải sản phẩm...</p>}

      {!loading && error && (
        <div>
          <p role="alert">{error}</p>
          <button type="button" onClick={() => setRetryCount((count) => count + 1)}>
            Thử lại
          </button>
        </div>
      )}

      {!loading && !error && products.length === 0 && (
        <p>Không có sản phẩm</p>
      )}

      {!loading && !error && products.length > 0 && displayedProducts.length === 0 && (
        <p>Không tìm thấy sản phẩm</p>
      )}

      {!loading && !error && pageProducts.length > 0 && (
        <div className="product-grid">
          {pageProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {!loading && !error && displayedProducts.length > 0 && pageProducts.length === 0 && (
        <p>Không có sản phẩm trên trang này.</p>
      )}

      {!loading && !error && pagination && (
        <Pagination
          page={pagination.page}
          totalPages={totalPages}
          getPageUrl={pagination.getPageUrl}
          ariaLabel="Phân trang sản phẩm trong danh mục"
        />
      )}
    </section>

  )
}
