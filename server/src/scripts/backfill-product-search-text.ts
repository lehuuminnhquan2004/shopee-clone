import { prisma } from "../lib/prisma.js";
import { normalizeSearchText } from "../lib/searchText.js";

const BATCH_SIZE = 100;

async function backfillProductSearchText(): Promise<void> {
    let lastId: bigint | undefined;
    let updatedCount = 0;

    while (true) {
        const products = await prisma.product.findMany({
            where: {
                searchText: "",
                ...(lastId === undefined ? {} : { id: { gt: lastId } }),
            },
            orderBy: { id: "asc" },
            take: BATCH_SIZE,
            select: { id: true, name: true },
        });

        if (products.length === 0) break;

        for (const product of products) {
            lastId = product.id;
            const searchText = normalizeSearchText(product.name);

            if (!searchText) continue;

            const affectedRows = await prisma.$executeRaw`
                UPDATE "products"
                SET "search_text" = ${searchText}
                WHERE "id" = ${product.id}
                AND "name" = ${product.name}
                AND "search_text" = ''
            `;

            updatedCount += affectedRows;
        }
    }

    console.log(`Đã cập nhật search_text cho ${updatedCount} sản phẩm.`);
}

backfillProductSearchText()
    .catch((error: unknown) => {
        console.error("Không thể cập nhật search_text:", error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());