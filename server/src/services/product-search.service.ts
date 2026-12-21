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
export type SearchMatchType = "exact" | "fuzzy";

type SearchProductResult = {
    data: SearchProductRow[];
    matchType: SearchMatchType;
    totalCount: bigint
};


type SearchInput = {
    normalized: string;
    terms: string[];
    sort: ProductSearchSort;
    limit: number;
    offset: number;
    categoryId?: bigint;
    minPrice?: bigint;
    maxPrice?: bigint;
    minRating?: number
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
const searchableProducts = Prisma.sql`
    FROM "products" AS p
    JOIN "shops" AS shop ON shop."id" = p."shop_id"
    WHERE p."status" = 'active'
      AND p."deleted_at" IS NULL
      AND shop."status" = 'active'
`;

function buildSearchScope(input: SearchInput): Prisma.Sql {
    const categoryFilter = input.categoryId === undefined
        ? Prisma.empty
        : Prisma.sql`
            AND EXISTS (
                SELECT 1
                FROM "categories" AS selected
                JOIN "categories" AS assigned
                  ON assigned."id" = p."category_id"
                WHERE selected."id" = ${input.categoryId}
                  AND selected."is_active" = TRUE
                  AND assigned."is_active" = TRUE
                  AND (
                      assigned."id" = selected."id"
                      OR assigned."parent_id" = selected."id"
                  )
            )
        `;

    const minPriceFilter = input.minPrice === undefined
        ? Prisma.empty
        : Prisma.sql`AND p."min_price" >= ${input.minPrice}`;

    const maxPriceFilter = input.maxPrice === undefined
        ? Prisma.empty
        : Prisma.sql`AND p."min_price" <= ${input.maxPrice}`;

    const minRatingFilter = input.minRating === undefined
        ? Prisma.empty
        : Prisma.sql`
        AND p."rating_count" > 0
        AND p."rating_avg" >= ${input.minRating}
    `;

    return Prisma.sql`
        ${searchableProducts}
        ${categoryFilter}
        ${minPriceFilter}
        ${maxPriceFilter}
        ${minRatingFilter}
    `;
}


function fetchSearchPage(
    tx: Prisma.TransactionClient,
    input: SearchInput,
    scope: Prisma.Sql,
    termFilter: Prisma.Sql,
): Promise<SearchProductRow[]> {
    const orderBy = buildOrderBy(input.sort, input.normalized);

    return tx.$queryRaw<SearchProductRow[]>(Prisma.sql`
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
        ${scope}
          AND ${termFilter}
        ORDER BY ${orderBy}
        LIMIT ${input.limit}
        OFFSET ${input.offset}
    `);
}
//Tổng số sản phẩm khớp truy vấn
async function countSearchMatches(
    tx: Prisma.TransactionClient,
    scope: Prisma.Sql,
    termFilter: Prisma.Sql,
): Promise<bigint> {
    const [row] = await tx.$queryRaw<{ total: bigint }[]>(Prisma.sql`
        SELECT COUNT(*) AS "total"
        ${scope}
          AND ${termFilter}
    `);

    return row?.total ?? 0n;
}

export async function findSearchProducts(
    input: SearchInput,
): Promise<SearchProductResult> {
    if (input.terms.length === 0) return { data: [], matchType: "exact", totalCount: 0n };

    const scope = buildSearchScope(input);

    const exactTerms = input.terms.map((term) =>
        Prisma.sql`p."search_text" LIKE ${"%" + term + "%"}`,
    );
    const exactFilter = Prisma.join(exactTerms, " AND ");

    return prisma.$transaction(async (tx) => {
        const exactCount = await countSearchMatches(tx, scope, exactFilter);

        if (exactCount > 0n) {
            const data = await fetchSearchPage(tx, input, scope, exactFilter);
            return { data, matchType: "exact", totalCount: exactCount };
        }

        if (!input.terms.some((term) => term.length >= 3)) {
            return { data: [], matchType: "exact", totalCount: 0n };
        }

        await tx.$queryRaw`
            SELECT set_config('pg_trgm.word_similarity_threshold', '0.40', true)
        `;

        const fuzzyTerms = input.terms.map((term, index) => {
            const exact = exactTerms[index];
            if (term.length < 3) return exact;
            return Prisma.sql`(${exact} OR p."search_text" %> ${term})`;
        });

        const fuzzyFilter = Prisma.join(fuzzyTerms, " AND ");
        const totalCount = await countSearchMatches(tx, scope, fuzzyFilter);
        const data = await fetchSearchPage(tx, input, scope, fuzzyFilter);
        return { data, matchType: "fuzzy", totalCount };
    }, { isolationLevel: "RepeatableRead" });
}