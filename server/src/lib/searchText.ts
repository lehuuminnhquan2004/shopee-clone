const MAX_QUERY_LENGTH = 100;
const MAX_QUERY_TERMS = 6;

export function normalizeSearchText(text: string): string {
    return text
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/đ/g, "d")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
}

export function parseQuery(raw: string): {
    normalized: string;
    terms: string[];
} {
    const normalized = normalizeSearchText(raw)
        .slice(0, MAX_QUERY_LENGTH)
        .trimEnd();

    if (normalized === "") {
        return { normalized, terms: [] };
    }

    const terms = [...new Set(normalized.split(" "))]
        .slice(0, MAX_QUERY_TERMS);

    return { normalized, terms };
}