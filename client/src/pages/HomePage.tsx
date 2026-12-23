import CategorySection from '../components/categories/CategorySection'
import ProductSection from '../components/products/ProductSection'
import './HomePage.css'


export default function HomePage() {
  return (
    <>
      <CategorySection />

      <section aria-labelledby="home-featured-title">
        <header className="home-featured-heading">
          <h2 id="home-featured-title">Sản phẩm nổi bật</h2>
          <p>Những sản phẩm được yêu thích nhất</p>
        </header>
        <ProductSection />
      </section>
    </>

  )
}
