import { OrderStatus } from "../generated/prisma/enums.js";


export type PreparationFilter = "unprocessed" | "processed";

export type SellerOrdersQuery = {
    page: number;
    limit: number;
    status?: OrderStatus;
    preparation?: PreparationFilter;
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

export function parsePositiveInteger(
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

    const data: SellerOrdersQuery = {
        page,
        limit,
    };

    if (input.status !== undefined) {
        if (!isOrderStatus(input.status)) {
            return {
                success: false,
                message: "Trạng thái đơn hàng không hợp lệ.",
            };
        }

        data.status = input.status;
    }

    if (input.preparation !== undefined) {
        if (
            input.preparation !== "unprocessed" &&
            input.preparation !== "processed"
        ) {
            return {
                success: false,
                message: "Bộ lọc chuẩn bị hàng không hợp lệ.",
            };
        }

        if (data.status !== "to_ship") {
            return {
                success: false,
                message:
                    "Bộ lọc chuẩn bị hàng chỉ áp dụng cho đơn chờ lấy hàng.",
            };
        }

        data.preparation = input.preparation;
    }

    return {
        success: true,
        data,
    };
}
