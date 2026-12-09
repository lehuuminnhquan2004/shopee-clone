import { prisma } from "../lib/prisma.js";
import {
    AUTO_COMPLETE_AFTER_MS,
    completeOrder,
} from "../services/order-completion.service.js";

const SCAN_INTERVAL_MS = 60_000;
const BATCH_SIZE = 50;

export async function runAutoCompleteOrders(): Promise<void> {
    const cutoff = new Date(Date.now() - AUTO_COMPLETE_AFTER_MS);
    let lastId: bigint | undefined;

    while (true) {
        const orders = await prisma.order.findMany({
            where: {
                status: "delivered",
                deliveredAt: { lte: cutoff },
                paidAt: { not: null },
                ...(lastId === undefined ? {} : { id: { gt: lastId } }),
            },
            orderBy: { id: "asc" },
            select: { id: true },
            take: BATCH_SIZE,
        });

        for (const order of orders) {
            try {
                await completeOrder({
                    orderId: order.id,
                    source: "system",
                });
            } catch (error) {
                console.error(
                    `Auto-complete failed for order ${order.id}:`,
                    error,
                );
            }

            lastId = order.id;
        }

        if (orders.length < BATCH_SIZE) {
            return;
        }
    }
}

export function startAutoCompleteOrdersJob(): void {
    let running = false;

    async function tick(): Promise<void> {
        if (running) {
            return;
        }

        running = true;

        try {
            await runAutoCompleteOrders();
        } catch (error) {
            console.error("Auto-complete order scan failed:", error);
        } finally {
            running = false;
        }
    }

    const timer = setInterval(() => {
        void tick();
    }, SCAN_INTERVAL_MS);

    timer.unref();
    void tick();
}