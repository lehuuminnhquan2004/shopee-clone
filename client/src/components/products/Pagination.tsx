import { Link } from "react-router";
import "./Pagination.css";

type PaginationProps = {
    page: number;
    totalPages: number;
    getPageUrl: (page: number) => string;
    ariaLabel: string;
};

export default function Pagination({
    page,
    totalPages,
    getPageUrl,
    ariaLabel,
}: PaginationProps) {
    if (totalPages === 0 || (totalPages === 1 && page === 1)) {
        return null;
    }

    const visibleCount = Math.min(4, totalPages);
    const firstPage = Math.max(
        1,
        Math.min(page - 1, totalPages - visibleCount + 1),
    );
    const visiblePages = Array.from(
        { length: visibleCount },
        (_, index) => firstPage + index,
    );

    const previousPage = page > 1 ? Math.min(page - 1, totalPages) : null;
    const nextPage = page < totalPages ? page + 1 : null;

    return (
        <nav className="pagination" aria-label={ariaLabel}>
            {previousPage === null ? (
                <span className="pagination__item pagination__item--disabled" aria-hidden="true">
                    ‹
                </span>
            ) : (
                <Link
                    className="pagination__item"
                    to={getPageUrl(previousPage)}
                    aria-label="Trang trước"
                >
                    ‹
                </Link>
            )}

            {visiblePages.map((pageNumber) =>
                pageNumber === page ? (
                    <span
                        key={pageNumber}
                        className="pagination__item"
                        aria-current="page"
                        aria-label={`Trang ${pageNumber}`}
                    >
                        {pageNumber}
                    </span>
                ) : (
                    <Link
                        key={pageNumber}
                        className="pagination__item"
                        to={getPageUrl(pageNumber)}
                        aria-label={`Trang ${pageNumber}`}
                    >
                        {pageNumber}
                    </Link>
                ),
            )}

            {nextPage === null ? (
                <span className="pagination__item pagination__item--disabled" aria-hidden="true">
                    ›
                </span>
            ) : (
                <Link
                    className="pagination__item"
                    to={getPageUrl(nextPage)}
                    aria-label="Trang sau"
                >
                    ›
                </Link>
            )}
        </nav>
    );
}