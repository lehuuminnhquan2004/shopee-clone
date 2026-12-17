const MAX_BIGINT = 9_223_372_036_854_775_807n;

export function parseProductId(value: unknown): bigint | null {
    if (typeof value !== "string" || !/^[1-9][0-9]{0,18}$/.test(value)) {
        return null;
    }

    const id = BigInt(value);
    return id <= MAX_BIGINT ? id : null;
}