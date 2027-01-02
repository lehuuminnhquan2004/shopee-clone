import { prisma } from "../lib/prisma.js";
import { deleteUpload } from "../lib/deleteUpload.js";

const SCAN_INTERVAL_MS = 60_000;
const RETRY_DELAY_MS = 5 * 60_000;
const BATCH_SIZE = 50;

const PRODUCT_IMAGE_KEY_PATTERN =
    /^shops\/[1-9][0-9]{0,18}\/products\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/;

async function isProductImageReferenced(key: string): Promise<boolean> {
    const urlMatches = [
        { equals: key },
        { endsWith: `/${key}` },
    ];

    const [mainImage, optionImage, orderItem] = await prisma.$transaction([
        prisma.productImage.findFirst({
            where: { OR: urlMatches.map((url) => ({ url })) },
            select: { id: true },
        }),
        prisma.tierOption.findFirst({
            where: { OR: urlMatches.map((imageUrl) => ({ imageUrl })) },
            select: { id: true },
        }),
        prisma.orderItem.findFirst({
            where: { OR: urlMatches.map((imageUrl) => ({ imageUrl })) },
            select: { id: true },
        }),
    ], { isolationLevel: "RepeatableRead" });

    return Boolean(mainImage || optionImage || orderItem);
}

export async function runCleanupProductImages(): Promise<void> {
    const candidates = await prisma.productImageUpload.findMany({
        where: {
            cleanupAfter: { lte: new Date() },
            usedAt: { not: null },
        },
        orderBy: [{ cleanupAfter: "asc" }, { key: "asc" }],
        take: BATCH_SIZE,
        select: { key: true, shopId: true, cleanupAfter: true },
    });

    for (const image of candidates) {
        const where = {
            key: image.key,
            shopId: image.shopId,
            cleanupAfter: image.cleanupAfter,
        };

        try {
            const validKey = PRODUCT_IMAGE_KEY_PATTERN.test(image.key)
                && image.key.startsWith(`shops/${image.shopId}/products/`);

            if (!validKey) {
                console.error("Không thể dọn ảnh sản phẩm với key không hợp lệ:", image.key);
            } else if (!(await isProductImageReferenced(image.key))) {
                await deleteUpload(image.key);
            }

            await prisma.productImageUpload.updateMany({
                where,
                data: { cleanupAfter: null },
            });
        } catch (error) {
            console.error("Dọn ảnh sản phẩm thất bại:", image.key, error);

            await prisma.productImageUpload.updateMany({
                where,
                data: { cleanupAfter: new Date(Date.now() + RETRY_DELAY_MS) },
            });
        }
    }
}

export function startCleanupProductImagesJob(): void {
    let running = false;

    async function tick(): Promise<void> {
        if (running) return;

        running = true;
        try {
            await runCleanupProductImages();
        } catch (error) {
            console.error("Không thể chạy job dọn ảnh sản phẩm:", error);
        } finally {
            running = false;
        }
    }

    const timer = setInterval(() => void tick(), SCAN_INTERVAL_MS);
    timer.unref();
    void tick();
}