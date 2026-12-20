import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";

export const PRODUCT_SEARCH_SORTS = [
    "relevance",
    "newest",
    "best_selling",
    "price_asc",
    "price_desc",
] as const;

export type ProductSearchSort = (typeof PRODUCT_SEARCH_SORTS)[number];

type SearchProductRow = {
    id: string;
    name: string;
    minPrice: string;
    soldCount: number;
    imageUrl: string | null;
};

type SearchInput = {
    normalized: string;
    terms: string[];
    sort: ProductSearchSort;
    limit: number;
    offset: number;
};

function buildOrderBy(sort: ProductSearchSort, normalized: string) {
    switch (sort) {
        case "newest":
            return Prisma.sql`p."created_at" DESC, p."id" DESC`;

        case "best_selling":
            return Prisma.sql`p."sold_count" DESC, p."id" DESC`;

        case "price_asc":
            return Prisma.sql`p."min_price" ASC, p."id" DESC`;

        case "price_desc":
            return Prisma.sql`p."min_price" DESC, p."id" DESC`;

        case "relevance":
            return Prisma.sql`
                (
                    0.55 * (
                        CASE
                            WHEN p."search_text" = ${normalized} THEN 1.0
                            WHEN p."search_text" LIKE ${normalized + " %"} THEN 0.9
                            WHEN (' ' || p."search_text" || ' ')
                                 LIKE ${"% " + normalized + " %"} THEN 0.8
                            ELSE 0.7 * word_similarity(${normalized}, p."search_text")
                        END
                    )
                    + 0.25 * LEAST(LN(1.0 + p."sold_count") / 10.0, 1.0)
                    + 0.15 * LEAST(1.0, GREATEST(0.0,
                        (p."rating_avg" * p."rating_count" + 4.0 * 10)
                        / (p."rating_count" + 10) / 5.0
                    ))
                    + 0.05 * LEAST(1.0, GREATEST(0.0,
                        1.0 - EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - p."created_at"))
                        / (30 * 86400.0)
                    ))
                ) DESC,
                p."id" DESC
            `;
    }
}

export async function findSearchProducts(input: SearchInput): Promise<SearchProductRow[]> {
    if (input.terms.length === 0) return [];

    const termFilters = input.terms.map((term) =>
        Prisma.sql`p."search_text" LIKE ${"%" + term + "%"}`,
    );

    const orderBy = buildOrderBy(input.sort, input.normalized);

    return prisma.$queryRaw<SearchProductRow[]>(Prisma.sql`
        SELECT
            p."id"::text AS "id",
            p."name",
            p."min_price"::text AS "minPrice",
            p."sold_count" AS "soldCount",
            (
                SELECT image."url"
                FROM "product_images" AS image
                WHERE image."product_id" = p."id"
                ORDER BY image."position" ASC, image."id" ASC
                LIMIT 1
            ) AS "imageUrl"
        FROM "products" AS p
        JOIN "shops" AS shop ON shop."id" = p."shop_id"
        WHERE p."status" = 'active'
          AND p."deleted_at" IS NULL
          AND shop."status" = 'active'
          AND ${Prisma.join(termFilters, " AND ")}
        ORDER BY ${orderBy}
        LIMIT ${input.limit}
        OFFSET ${input.offset}
    `);
}