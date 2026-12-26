import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { getForwardDirection, getForwardRecipient } from "./order-return.service.js";

export type AdminReturnQueue =
    | "requested" | "awaiting_return" | "in_transit"
    | "received" | "forward" | "all" | "transport";

const PAGE_SIZE = 20;
export const ADMIN_RETURN_MAX_PAGE = 1000;

export const RETURN_TRANSPORT_PHASES = [
    "pickup",
    "warehouse",
    "delivery",
] as const;

export type ReturnTransportPhase = typeof RETURN_TRANSPORT_PHASES[number];

export async function listAdminOrderReturns(
    queue: AdminReturnQueue,
    page: number,
    transportPhase?: ReturnTransportPhase,
) {
    let where: Prisma.OrderReturnWhereInput = {};

    if (queue === "transport") {
        const awaitingHandover = {
            status: "awaiting_return",
            handoverDueAt: { gt: new Date() },
            shipments: {
                some: {
                    direction: "return_pickup",
                    carrier: "SIMULATED",
                    status: "created",
                },
            },
        } satisfies Prisma.OrderReturnWhereInput;

        const pickup = {
            ...awaitingHandover,
            handoverMethod: "pickup",
        } satisfies Prisma.OrderReturnWhereInput;

        const warehouse = {
            OR: [
                { ...awaitingHandover, handoverMethod: "drop_off" },
                {
                    status: "in_transit",
                    handoverMethod: "pickup",
                    shipments: {
                        some: {
                            direction: "return_pickup",
                            carrier: "SIMULATED",
                            status: "in_transit",
                        },
                    },
                },
            ],
        } satisfies Prisma.OrderReturnWhereInput;

        const delivery = {
            OR: [
                {
                    inspectedAt: { not: null },
                    status: "refunded",
                    shipments: { none: { direction: "return_to_shop", status: { notIn: ["created", "in_transit"] } } },
                },
                {
                    inspectedAt: { not: null },
                    status: "rejected",
                    shipments: { none: { direction: "return_to_buyer", status: { notIn: ["created", "in_transit"] } } },
                },
            ],
        }satisfies Prisma.OrderReturnWhereInput;

        const transportFilters = { pickup, warehouse, delivery };

        where = transportPhase
            ? transportFilters[transportPhase]
            : { OR: Object.values(transportFilters) };


    } else if (queue === "forward") {
        where = {
            inspectedAt: { not: null },
            OR: [
                {
                    status: "refunded",
                    shipments: {
                        none: { direction: "return_to_shop", status: "delivered" },
                    },
                },
                {
                    status: "rejected",
                    shipments: {
                        none: { direction: "return_to_buyer", status: "delivered" },
                    },
                },
            ],
        };
    } else if (queue !== "all") {
        where = { status: queue };
    }

    const rows = await prisma.orderReturn.findMany({
        where,
        orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE + 1,
        select: {
            id: true,
            status: true,
            reason: true,
            rejectReason: true,
            requestedAt: true,
            handoverMethod: true,
            handoverDueAt: true,
            handedOverAt: true,
            receivedAt: true,
            inspectedAt: true,
            cancelledAt: true,
            order: {
                select: {
                    id: true,
                    orderCode: true,
                    status: true,
                    totalAmount: true,
                    shippingAddress: true,
                    receiverName: true,
                    receiverPhone: true,
                    shipment: {
                        select: {
                            pickupAddress: true,
                            pickupContactName: true,
                            pickupContactPhone: true,
                        },
                    },
                    shop: { select: { name: true } },
                    items: {
                        select: {
                            id: true,
                            productName: true,
                            modelName: true,
                            quantity: true,
                        },
                    },
                },
            },
            shipments: {
                select: {
                    id: true,
                    direction: true,
                    status: true,
                    trackingCode: true,
                    pickupAddress: true,
                    pickupContactName: true,
                    pickupContactPhone: true,
                    pickedUpAt: true,
                    deliveredAt: true,
                },
            },
            refund: {
                select: { id: true, amount: true, createdAt: true },
            },
        },
    });

    return {
        returns: rows.slice(0, PAGE_SIZE).map((row) => {
            const direction = getForwardDirection(row);
            const { shippingAddress, receiverName, receiverPhone, shipment, ...order } = row.order;

            return {
                ...row,
                id: row.id.toString(),
                order: {
                    ...order,
                    id: order.id.toString(),
                    totalAmount: order.totalAmount.toString(),
                    items: order.items.map((item) => ({
                        ...item,
                        id: item.id.toString(),
                    })),
                },
                shipments: row.shipments.map((shipment) => ({
                    ...shipment,
                    id: shipment.id.toString(),
                })),
                refund: row.refund
                    ? {
                        ...row.refund,
                        id: row.refund.id.toString(),
                        amount: row.refund.amount.toString(),
                    }
                    : null,
                forwardRecipient: direction
                    ? getForwardRecipient({ shippingAddress, receiverName, receiverPhone, shipment }, direction)
                    : null,
            };
        }),
        pagination: { page, hasNextPage: page < ADMIN_RETURN_MAX_PAGE && rows.length > PAGE_SIZE },
    };
}
