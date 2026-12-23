import type { CategoryCardData } from '../../types/category'
import { useState } from "react";
import { Link } from "react-router";
import './CategoryCard.css'

type CategoryCardProps = {
    category: CategoryCardData;
}
export default function CategoryCard({ category }: CategoryCardProps) {
    const [failedIconUrl, setFailedIconUrl] = useState<string | null>(null);
    const hue = Array.from(category.id).reduce(
        (hash, character) => (hash * 31 + character.charCodeAt(0)) % 360,
        0,
    );

    return (
        <Link
            to={`/categories/${category.id}`}
            className="category-card"
        >
            <span
                className="category-icon"
                aria-hidden="true"
                style={{
                    background: `linear-gradient(145deg, hsl(${hue} 72% 96%), hsl(${hue} 70% 87%))`,
                    color: `hsl(${hue} 58% 30%)`,
                }}
            >
                {category.iconUrl && category.iconUrl !== failedIconUrl ? (
                    <img
                        src={category.iconUrl}
                        alt=""
                        loading="lazy"
                        onError={() => setFailedIconUrl(category.iconUrl)}
                    />
                ) : (
                    category.name.trim().charAt(0).toLocaleUpperCase("vi")
                )}
            </span>

            <span className="category-name">
                {category.name}
            </span>
        </Link>
    )
}
