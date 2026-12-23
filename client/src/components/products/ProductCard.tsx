import type { ProductCardData } from "../../types/product"
import { Link } from "react-router";
import './ProductCard.css'

type ProductCardProps = {
    product: ProductCardData;
};

export default function ProductCard({ product }: ProductCardProps) {

    const soldCount = product.soldCount;
    const soldLabel = soldCount < 1000
        ? String(soldCount)
        : `${Math.floor(soldCount / 1000)}k+`;

    return (
        <article className="product-card">
            <Link to={`/products/${product.id}`}>
                <div className="product-card-image">
                    <img
                        src={product.imageUrl ?? 'https://cdn.tgdd.vn/2020/03/GameApp/unnamed-200x200-3.png'}
                        alt=""
                        loading="lazy"
                    />
                </div>
                <div className="product-card-body">
                    <h3 className="product-card-name">{product.name}</h3>
                    <div className="product-card-meta">
                        <p className="product-card-price">
                            {BigInt(product.minPrice).toLocaleString("vi-VN")}
                            <span className="product-card-currency">₫</span>
                        </p>

                        <span className="product-card-sold">
                            {soldLabel} đã bán
                        </span>
                    </div>
                </div>
            </Link>
        </article>

    )
}
