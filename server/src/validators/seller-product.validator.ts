type ProductTierInput = {
    name: string;
    options: string[];
    optionImageKeys: (string | null)[];
};

type ProductModelInput = {
    optionIndexes: number[];
    sku: string | null;
    gtin: string | null;
    price: bigint;
    stock: number;
};

export type CreateSellerProductInput = {
    categoryId: bigint;
    name: string;
    description: string;
    conditionType: "new" | "used";
    weightGram: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    imageKeys: string[];
    tiers: ProductTierInput[];
    models: ProductModelInput[];
};

export class ProductValidationError extends Error {
    constructor(public readonly field: string, message: string) {
        super(message);
        this.name = "ProductValidationError";
    }
}

export function invalid(field: string, message: string): never {
    throw new ProductValidationError(field, message);
}

export function readObject(value: unknown, field: string): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        invalid(field, "Phải là một object.");
    }

    return value as Record<string, unknown>;
}

export function readArray(
    value: unknown,
    field: string,
    min: number,
    max: number,
): unknown[] {
    if (!Array.isArray(value) || value.length < min || value.length > max) {
        invalid(field, `Phải có từ ${min} đến ${max} phần tử.`);
    }

    return value;
}

export function readText(value: unknown, field: string, min: number, max: number): string {
    if (typeof value !== "string") {
        invalid(field, "Phải là chuỗi.");
    }

    const text = value.trim().normalize("NFC");

    if (text.includes("\u0000")) invalid(field, "Không được chứa ký tự NUL.");

    if (text.length < min || text.length > max) {
        invalid(field, `Phải có từ ${min} đến ${max} ký tự.`);
    }

    return text;
}

export function readInteger(value: unknown, field: string, min: number, max: number): number {
    if (
        typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < min ||
        value > max
    ) {
        invalid(field, `Phải là số nguyên từ ${min} đến ${max}.`);
    }

    return value;
}

export function readDimension(value: unknown, field: string): number {
    if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0.1 ||
        value > 300 ||
        !Number.isInteger(value * 10)
    ) {
        invalid(field, "Phải từ 0,1 đến 300 cm và có tối đa một chữ số thập phân.");
    }

    return value;
}

export function addUnique(seen: Set<string>, value: string, field: string): void {
    if (seen.has(value)) {
        invalid(field, "Giá trị bị trùng.");
    }

    seen.add(value);
}

export function readGtin(value: unknown, field: string): string | null {
    if (value === undefined || value === null) return null;

    const gtin = readText(value, field, 8, 14);

    if (!/^(?:[0-9]{8}|[0-9]{12}|[0-9]{13}|[0-9]{14})$/.test(gtin)) {
        invalid(field, "GTIN phải gồm 8, 12, 13 hoặc 14 chữ số.");
    }

    let sum = 0;
    let weight = 3;

    for (let index = gtin.length - 2; index >= 0; index--) {
        sum += Number(gtin.charAt(index)) * weight;
        weight = weight === 3 ? 1 : 3;
    }

    const checkDigit = (10 - (sum % 10)) % 10;

    if (checkDigit !== Number(gtin.charAt(gtin.length - 1))) {
        invalid(field, "Chữ số kiểm tra GTIN không hợp lệ.");
    }

    return gtin;
}
export function readSku(
    value: unknown,
    field: string,
): string | null | undefined {
    if (value === undefined || value === null) return value;

    const sku = readText(value, field, 1, 100).toUpperCase();

    if (sku.length > 100) {
        invalid(field, "SKU sau khi chuẩn hóa không được quá 100 ký tự.");
    }

    return sku;
}

const MAX_BIGINT = 9_223_372_036_854_775_807n;
const IMAGE_KEY_PATTERN =
    /^shops\/[1-9][0-9]{0,18}\/products\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/;

export function parseCreateSellerProduct(body: unknown): CreateSellerProductInput {
    const input = readObject(body, "body");

    const rawCategoryId = input.categoryId;

    if (
        typeof rawCategoryId !== "string" ||
        !/^[1-9][0-9]{0,18}$/.test(rawCategoryId)
    ) {
        invalid("categoryId", "ID danh mục không hợp lệ.");
    }

    const categoryId = BigInt(rawCategoryId);

    if (categoryId > MAX_BIGINT) {
        invalid("categoryId", "ID danh mục vượt giới hạn.");
    }

    const conditionType = input.conditionType;

    if (conditionType !== "new" && conditionType !== "used") {
        invalid("conditionType", "Tình trạng sản phẩm phải là new hoặc used.");
    }

    const imageKeySet = new Set<string>();
    const imageKeys = readArray(input.imageKeys, "imageKeys", 1, 9).map(
        (value, index) => {
            const field = `imageKeys.${index}`;

            if (typeof value !== "string" || !IMAGE_KEY_PATTERN.test(value)) {
                invalid(field, "Khóa ảnh sản phẩm không đúng định dạng.");
            }

            addUnique(imageKeySet, value, field);
            return value;
        },
    );

    const tierNameSet = new Set<string>();
    const tiers = readArray(input.tiers, "tiers", 0, 2).map((value, index) => {
        const field = `tiers.${index}`;
        const tier = readObject(value, field);
        const name = readText(tier.name, `${field}.name`, 1, 30);

        addUnique(tierNameSet, name.toLowerCase(), `${field}.name`);

        const optionSet = new Set<string>();
        const options = readArray(tier.options, `${field}.options`, 1, 20).map(
            (option, optionIndex) => {
                const optionField = `${field}.options.${optionIndex}`;
                const label = readText(option, optionField, 1, 50);

                addUnique(optionSet, label.toLowerCase(), optionField);
                return label;
            },
        );

        const imageField = `${field}.optionImageKeys`;
        const rawImageKeys = tier.optionImageKeys;
        let optionImageKeys: (string | null)[] = [];

        if (rawImageKeys !== undefined) {
            if (index !== 0) {
                invalid(imageField, "Chỉ nhóm phân loại đầu tiên hỗ trợ ảnh.");
            }

            optionImageKeys = readArray(rawImageKeys, imageField, options.length, options.length)
                .map((key, optionIndex) => {
                    if (key === null) return null;

                    const keyField = `${imageField}.${optionIndex}`;
                    if (typeof key !== "string" || !IMAGE_KEY_PATTERN.test(key)) {
                        invalid(keyField, "Khóa ảnh phân loại không đúng định dạng.");
                    }

                    addUnique(imageKeySet, key, keyField);
                    return key;
                });
        }

        return { name, options, optionImageKeys };
    });

    const combinationSet = new Set<string>();
    const skuSet = new Set<string>();

    const models = readArray(
        input.models,
        "models",
        1,
        tiers.length === 0 ? 1 : 100,
    ).map((value, index) => {
        const field = `models.${index}`;
        const model = readObject(value, field);

        const rawIndexes = readArray(
            model.optionIndexes,
            `${field}.optionIndexes`,
            tiers.length,
            tiers.length,
        );

        const optionIndexes = tiers.map((tier, tierIndex) =>
            readInteger(
                rawIndexes[tierIndex],
                `${field}.optionIndexes.${tierIndex}`,
                0,
                tier.options.length - 1,
            ),
        );

        addUnique(combinationSet, optionIndexes.join(":"), `${field}.optionIndexes`);

        const sku = readSku(model.sku, `${field}.sku`) ?? null;

        if (sku !== null) {
            addUnique(skuSet, sku, `${field}.sku`);
        }

        return {
            optionIndexes,
            sku,
            gtin: readGtin(model.gtin, `${field}.gtin`),
            price: BigInt(readInteger(model.price, `${field}.price`, 1_000, 100_000_000)),
            stock: readInteger(model.stock, `${field}.stock`, 0, 100_000),
        };
    });

    return {
        categoryId,
        name: readText(input.name, "name", 5, 255),
        description: readText(input.description, "description", 20, 5_000),
        conditionType,
        weightGram: readInteger(input.weightGram, "weightGram", 1, 50_000),
        lengthCm: readDimension(input.lengthCm, "lengthCm"),
        widthCm: readDimension(input.widthCm, "widthCm"),
        heightCm: readDimension(input.heightCm, "heightCm"),
        imageKeys,
        tiers,
        models,
    };
}

export type UpdateSellerModelCommerceInput = {
    price?: bigint;
    originalPrice?: bigint;
    stock?: number;
    sku?: string | null;
};

export function parseSellerModelCommerce(
    body: unknown,
): UpdateSellerModelCommerceInput {
    const input = readObject(body, "body");

    if (Object.keys(input).some(
        (key) => key !== "price" && key !== "originalPrice" && key !== "stock" && key !== "sku",
    )) {
        invalid("body", "Chỉ được cập nhật giá, tồn kho và SKU.");
    }

    if (
        input.price === undefined &&
        input.originalPrice === undefined &&
        input.stock === undefined &&
        input.sku === undefined
    ) {
        invalid("body", "Cần gửi giá, tồn kho hoặc SKU.");
    }

    return {
        price: input.price === undefined
            ? undefined
            : BigInt(readInteger(input.price, "price", 1_000, 100_000_000)),
        originalPrice: input.originalPrice === undefined
            ? undefined
            : BigInt(readInteger(input.originalPrice, "originalPrice", 1_000, 100_000_000)),
        stock: input.stock === undefined
            ? undefined
            : readInteger(input.stock, "stock", 0, 100_000),
        sku: readSku(input.sku, "sku"),
    };
}


