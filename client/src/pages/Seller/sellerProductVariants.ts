export type TierDraft = {
    name: string;
    optionsText: string;
};

export function parseTierDrafts(drafts: TierDraft[]) {
    return drafts.map((tier) => ({
        name: tier.name.trim(),
        options: tier.optionsText
            .split(/\r?\n/)
            .map((option) => option.trim())
            .filter(Boolean),
    }));
}

export function buildVariantRows(tiers: ReturnType<typeof parseTierDrafts>) {
    if (tiers.length === 0) {
        return [{ key: "default", label: "Mặc định", optionIndexes: [] }];
    }

    return tiers.reduce(
        (rows, tier) =>
            rows.flatMap((row) =>
                tier.options.map((option, index) => {
                    const labels = [...row.labels, option];

                    return {
                        labels,
                        optionIndexes: [...row.optionIndexes, index],
                    };
                }),
            ),
        [{ labels: [] as string[], optionIndexes: [] as number[] }],
    ).map((row) => ({
        key: JSON.stringify(
            row.labels.map((label) => label.normalize("NFC").toLowerCase()),
        ),
        label: row.labels.join(" / "),
        optionIndexes: row.optionIndexes,
    }));
}