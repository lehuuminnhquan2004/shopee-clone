import type {
    HandoverMethod,
} from "../generated/prisma/enums.js";

export type CreateShipmentInput = {
    handoverMethod: HandoverMethod;
};

type ValidationResult =
    | {
        success: true;
        data: CreateShipmentInput;
    }
    | {
        success: false;
        message: string;
    };

export function parseCreateShipmentInput(
    body: unknown,
): ValidationResult {
    if (
        typeof body !== "object" ||
        body === null ||
        Array.isArray(body)
    ) {
        return {
            success: false,
            message: "Thông tin chuẩn bị hàng không hợp lệ.",
        };
    }

    const input = body as Record<string, unknown>;
    const handoverMethod = input.handoverMethod;

    if (
        handoverMethod !== "pickup" &&
        handoverMethod !== "drop_off"
    ) {
        return {
            success: false,
            message: "Vui lòng chọn cách bàn giao hàng hợp lệ.",
        };
    }

    return {
        success: true,
        data: {
            handoverMethod,
        },
    };
}