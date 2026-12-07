

export type ShipmentsPaginationQuery = {
    page: number;
    limit: number;
};

type ValidationResult =
    | { success: true; data: ShipmentsPaginationQuery }
    | { success: false; message: string };

function parsePositiveInteger(
    value: unknown,
    defaultValue: number,
    maxValue: number,
): number | null {
    if (value === undefined) {
        return defaultValue;
    }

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

export function parseShipmentsPaginationQuery(
    query: unknown,
): ValidationResult {
    if (
        typeof query !== "object" ||
        query === null ||
        Array.isArray(query)
    ) {
        return {
            success: false,
            message: "Thông tin phân trang không hợp lệ.",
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
            message: "Số vận đơn mỗi trang phải từ 1 đến 50.",
        };
    }

    return {
        success: true,
        data: { page, limit },
    };
}
