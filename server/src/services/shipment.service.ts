import { randomUUID } from "node:crypto";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { CreateShipmentInput } from "../validators/shipment.validator.js";


const shipmentSelect = {
    id: true,
    orderId: true,
    trackingCode: true,
    carrier: true,
    status: true,
    handoverMethod: true,
    pickupAddress: true,
    pickupContactName: true,
    pickupContactPhone: true,
    createdAt: true,
} satisfies Prisma.ShipmentSelect;


export class ShipmentError extends Error {
    constructor(
        public readonly status: number,
        public readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = "ShipmentError";
    }
}
export type PickupContactSnapshot = {
    pickupAddress: string;
    pickupContactName: string;
    pickupContactPhone: string;
};

export async function getPickupContact(
    tx: Prisma.TransactionClient,
    ownerId: bigint,
): Promise<PickupContactSnapshot> {
    const address = await tx.userAddress.findFirst({
        where: {
            userId: ownerId,
            isPickupAddress: true,
            deletedAt: null,
        },
        select: {
            receiverName: true,
            receiverPhone: true,
            addressDetail: true,
            ward: {
                select: {
                    name: true,
                    province: {
                        select: {
                            name: true,
                        },
                    },
                },
            },
        },

    });
    if (!address) {
        throw new ShipmentError(
            409,
            "PICKUP_ADDRESS_REQUIRED",
            "Vui lòng thiết lập địa chỉ lấy hàng của shop " +
            "trước khi yêu cầu lấy hàng.",
        );
    }
    return {
        pickupAddress: [
            address.addressDetail,
            address.ward.name,
            address.ward.province.name,
        ].join(", "),

        pickupContactName: address.receiverName,
        pickupContactPhone: address.receiverPhone,
    };
}

export async function createSellerShipment(
    userId: bigint,
    orderId: bigint,
    input: CreateShipmentInput,
) {
    const result = await prisma.$transaction(
        async (tx) => {
            const shop = await tx.shop.findUnique({
                where: {
                    ownerId: userId,
                },
                select: {
                    id: true,
                    ownerId: true,
                    status: true,
                },
            });

            if (!shop) {
                throw new ShipmentError(
                    403,
                    "SHOP_REQUIRED",
                    "Bạn chưa sở hữu shop.",
                );
            }

            if (shop.status !== "active") {
                throw new ShipmentError(
                    403,
                    "SHOP_NOT_ACTIVE",
                    "Shop hiện không được phép chuẩn bị đơn.",
                );
            }

            // Timd và lock dòng dữ liệu đang xem đến khi hết transaction
            const lockedOrders = await tx.$queryRaw<
                Array<{ id: bigint }>
            >`
                SELECT "id"
                FROM "orders"
                WHERE "id" = ${orderId}
                  AND "shop_id" = ${shop.id}
                FOR UPDATE
            `;

            if (lockedOrders.length === 0) {
                throw new ShipmentError(
                    404,
                    "ORDER_NOT_FOUND",
                    "Không tìm thấy đơn hàng của shop.",
                );
            }

            // Đọc trạng thái sau khi đã lấy được khóa.
            const order = await tx.order.findUniqueOrThrow({
                where: {
                    id: orderId,
                },
                select: {
                    status: true,
                },
            });
            if (order.status !== "to_ship") {
                throw new ShipmentError(
                    409,
                    "ORDER_NOT_READY_FOR_SHIPMENT",
                    "Chỉ có thể chuẩn bị đơn đang chờ lấy hàng.",
                );
            }
            const existing = await tx.shipment.findUnique({
                where: {
                    orderId,
                },
                select: shipmentSelect,
            });
            //Đơn hàng shipment của order đã được tạo rồi
            if (existing) {
                if (existing.status !== "created") {
                    throw new ShipmentError(
                        409,
                        "SHIPMENT_STATE_CONFLICT",
                        "Vận đơn đã chuyển trạng thái. " +
                        "Vui lòng tải lại danh sách.",
                    );
                }

                if (existing.handoverMethod !== input.handoverMethod) {
                    throw new ShipmentError(
                        409,
                        "SHIPMENT_METHOD_CONFLICT",
                        "Đơn đã được chuẩn bị với cách bàn giao khác.",
                    );
                }

                // Yêu cầu gửi lại: trả shipment cũ.
                return {
                    shipment: existing,
                    reused: true,
                };
            }
            // Lấy địa chỉ lấy hàng
            const pickupContact =
                input.handoverMethod === "pickup"
                    ? await getPickupContact(tx, shop.ownerId)
                    : null;

            const shipment = await tx.shipment.create({
                data: {
                    orderId,

                    // Mã nội bộ dùng cho bản mô phỏng.
                    trackingCode: `SIM-${randomUUID()}`,
                    carrier: "SIMULATED",

                    status: "created",
                    handoverMethod: input.handoverMethod,

                    pickupAddress:
                        pickupContact?.pickupAddress ?? null,
                    pickupContactName:
                        pickupContact?.pickupContactName ?? null,
                    pickupContactPhone:
                        pickupContact?.pickupContactPhone ?? null,
                },
                select: shipmentSelect,
            });

            // Order vẫn là to_ship.
            // Bước này không thay đổi tồn kho.
            return {
                shipment,
                reused: false,
            };
        },
        {
            isolationLevel: "ReadCommitted",
            maxWait: 5000,
            timeout: 10000,
        },
    )

    return {
        reused: result.reused,
        shipment: {
            id: result.shipment.id.toString(),
            orderId: result.shipment.orderId.toString(),
            trackingCode: result.shipment.trackingCode,
            carrier: result.shipment.carrier,
            status: result.shipment.status,
            handoverMethod: result.shipment.handoverMethod,
            pickupAddress: result.shipment.pickupAddress,
            pickupContactName: result.shipment.pickupContactName,
            pickupContactPhone: result.shipment.pickupContactPhone,
            createdAt: result.shipment.createdAt.toISOString(),
        },
    };
}