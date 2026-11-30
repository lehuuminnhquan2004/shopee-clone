import { OrderStatus } from "../generated/prisma/enums.js";

export type SellerOrdersQuery = {
    page: number;
    limit: number;
    status?: OrderStatus;
};

type ValidationResult =
    | {
        success: true;
        data: SellerOrdersQuery;
    }
    | {
        success: false;
        message: string;
    };

function parsePositiveInteger(
    value: unknown,
    defaultValue: number,
    maxValue: number,
): number | null {
    if (value === undefined) {
        return defaultValue;
    }

    // Không nhận chuỗi rỗng, số âm, số thập phân,
    // mảng hoặc object.
    if (
        typeof value !== "string" ||
        !/^[1-9]\d{0,8}$/.test(value)
    ) {
        return null;
    }

    const number = Number(value);

    if (!Number.isSafeInteger(number) || number > maxValue) {
        return null;
    }

    return number;
}

function isOrderStatus(value: unknown): value is OrderStatus {
    return (
        typeof value === "string" &&
        Object.values(OrderStatus).some(
            (status) => status === value,
        )
    );
}

export function parseSellerOrdersQuery(
    query: unknown,
): ValidationResult {
    if (
        typeof query !== "object" ||
        query === null ||
        Array.isArray(query)
    ) {
        return {
            success: false,
            message: "Thông tin lọc đơn hàng không hợp lệ.",
        };
    }

    const input = query as Record<string, unknown>;

    const page = parsePositiveInteger(input.page, 1, 100000);
    const limit = parsePositiveInteger(input.limit, 20, 50);

    if (page === null) {
        return {
            success: false,
            message: "Trang phải là số nguyên từ 1 đến 100000.",
        };
    }

    if (limit === null) {
        return {
            success: false,
            message: "Số đơn mỗi trang phải từ 1 đến 50.",
        };
    }

    if (input.status === undefined) {
        return {
            success: true,
            data: { page, limit },
        };
    }

    if (!isOrderStatus(input.status)) {
        return {
            success: false,
            message: "Trạng thái đơn hàng không hợp lệ.",
        };
    }

    return {
        success: true,
        data: {
            page,
            limit,
            status: input.status,
        },
    };
}
