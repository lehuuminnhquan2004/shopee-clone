import { prisma } from "../lib/prisma.js";
import { expireOrderReturn } from "../services/order-return.service.js";

const SCAN_INTERVAL_MS = 60_000;
const BATCH_SIZE = 50;

export async function runExpireOrderReturns(): Promise<void> {
    const cutoff = new Date();
    let lastId: bigint | undefined;

    while (true) {
        const candidates = await prisma.orderReturn.findMany({
            where: {
                status: "awaiting_return",
                handoverDueAt: { lte: cutoff },
                ...(lastId === undefined ? {} : { id: { gt: lastId } }),
            },
            orderBy: { id: "asc" },
            select: { id: true, orderId: true },
            take: BATCH_SIZE,
        });

        for (const candidate of candidates) {
            try {
                await expireOrderReturn(candidate.orderId);
            } catch (error) {
                console.error(
                    `Expire return ${candidate.id} for order ${candidate.orderId} failed:`,
                    error,
                );
            }

            lastId = candidate.id;
        }

        if (candidates.length < BATCH_SIZE) {
            return;
        }
    }
}

export function startExpireOrderReturnsJob(): void {
    let running = false;

    async function tick(): Promise<void> {
        if (running) return;

        running = true;

        try {
            await runExpireOrderReturns();
        } catch (error) {
            console.error("Expire order return scan failed:", error);
        } finally {
            running = false;
        }
    }

    const timer = setInterval(() => void tick(), SCAN_INTERVAL_MS);
    timer.unref();
    void tick();
}
