import { useEffect, useRef, useState } from 'react'
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi'
import type { CategoryCardData } from '../../types/category'
import { getCategories } from '../../api/categoriesApi'
import { getApiErrorMessage } from '../../lib/api'
import CategoryCard from './CategoryCard'
import './CategorySection.css'

export default function CategorySection() {
  const [categories, setCategories] = useState<CategoryCardData[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [retryCount, setRetryCount] = useState(0)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [scrollEdges, setScrollEdges] = useState({ left: false, right: false })
  const showCategories = !loading && !error && categories.length > 0

  useEffect(() => {
    if (!showCategories) return

    const scroller = scrollerRef.current
    const grid = scroller?.firstElementChild
    if (!scroller || !grid) return

    function updateEdges() {
      if (!scroller) return
      const { scrollLeft, scrollWidth, clientWidth } = scroller
      const left = scrollLeft > 1
      const right = scrollWidth - clientWidth - scrollLeft > 1
      setScrollEdges((previous) =>
        previous.left === left && previous.right === right ? previous : { left, right },
      )
    }

    const observer = new ResizeObserver(updateEdges)
    observer.observe(scroller)
    observer.observe(grid)
    scroller.addEventListener('scroll', updateEdges, { passive: true })

    return () => {
      observer.disconnect()
      scroller.removeEventListener('scroll', updateEdges)
    }
  }, [showCategories])

  function scrollCategories(direction: -1 | 1) {
    const scroller = scrollerRef.current
    if (!scroller) return

    scroller.scrollBy({
      left: direction * scroller.clientWidth * 0.8,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }

  useEffect(() => {
    let ignore = false

    async function fetchCategories() {
      setLoading(true)
      setError(null)

      try {
        const data = await getCategories()
        if (!ignore) {
          setCategories(data)
        }
      } catch (err) {
        if (!ignore) {
          console.error(err)
          setError(getApiErrorMessage(err, 'Không lấy được danh mục'))
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    fetchCategories()
    return () => {
      ignore = true
    }
  }, [retryCount])

  return (
    <section className="category-section" aria-labelledby="home-category-title">
      <h2 className="category-section-title" id="home-category-title">DANH MỤC</h2>

      <div className="category-section-content">
        {loading && <p>Đang tải danh mục...</p>}

        {!loading && error && (
          <div>
            <p role="alert">{error}</p>
            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
            >
              Thử lại
            </button>
          </div>
        )}

        {!loading && !error && categories.length === 0 && (
          <p>Danh mục đang trống</p>
        )}

        {showCategories && (
          <div className="category-carousel">
            <div className="category-grid-wrapper" id="home-category-grid" ref={scrollerRef}>
              <div className="category-grid">
                {categories.map((category) => (
                  <CategoryCard key={category.id} category={category} />
                ))}
              </div>
            </div>
            {(scrollEdges.left || scrollEdges.right) && (
              <>
                <button
                  type="button"
                  className="category-carousel__arrow category-carousel__arrow--previous"
                  aria-label="Xem danh mục phía trước"
                  aria-controls="home-category-grid"
                  disabled={!scrollEdges.left}
                  onClick={() => scrollCategories(-1)}
                >
                  <FiChevronLeft size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="category-carousel__arrow category-carousel__arrow--next"
                  aria-label="Xem danh mục tiếp theo"
                  aria-controls="home-category-grid"
                  disabled={!scrollEdges.right}
                  onClick={() => scrollCategories(1)}
                >
                  <FiChevronRight size={20} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
