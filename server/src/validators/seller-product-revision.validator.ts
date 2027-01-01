//Sửa sản phẩm cần chờ duyệt

const IMAGE_KEY_PATTERN =
    /^shops\/[1-9][0-9]{0,18}\/products\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/;

import { Prisma } from "../generated/prisma/client.js";
import { getDraftImageKey, SellerProductError, SellerProductTarget } from "../services/seller-product.service.js";
import { parseProductId } from "./product-id.validator.js";
import { addUnique, invalid, readArray, readInteger, readObject, readText } from "./seller-product.validator.js";

export type SellerProductRevisionPayload = {
    name?: string;
    description?: string | null;
    categoryId?: string;
    imageKeys?: string[];
};
export type SaveSellerProductRevisionInput = {
    expected: { id: bigint; version: number } | null;
    payload: SellerProductRevisionPayload;
};

export function parseSellerProductRevisionVersion(
    value: unknown,
    field = "version",
): number {
    return readInteger(value, field, 1, 2_147_483_647);
}

export function parseSaveSellerProductRevision(
    body: unknown,
): SaveSellerProductRevisionInput {
    const input = readObject(body, "body");
    let expected: SaveSellerProductRevisionInput["expected"] = null;

    if (input.expected !== null) {
        const token = readObject(input.expected, "expected");
        const id = parseProductId(token.id);

        if (id === null) {
            invalid("expected.id", "ID bản sửa không hợp lệ.");
        }

        expected = {
            id,
            version: parseSellerProductRevisionVersion(
                token.version,
                "expected.version",
            ),
        };
    }

    const raw = readObject(input.payload, "payload");
    const allowedFields = new Set(["name", "description", "categoryId", "imageKeys"]);

    if (Object.keys(raw).length === 0) {
        invalid("payload", "Hãy nhập ít nhất một thay đổi.");
    }

    for (const field of Object.keys(raw)) {
        if (!allowedFields.has(field)) {
            invalid(`payload.${field}`, "Trường này chưa được hỗ trợ trong bản sửa.");
        }
    }
    const payload: SellerProductRevisionPayload = {};

    if ("name" in raw) {
        payload.name = readText(raw.name, "payload.name", 5, 255);
    }

    if ("description" in raw) {
        payload.description = raw.description === null
            ? null
            : readText(raw.description, "payload.description", 20, 5_000);
    }

    if ("categoryId" in raw) {
        const categoryId = parseProductId(raw.categoryId);
        if (categoryId === null) {
            invalid("payload.categoryId", "ID danh mục không hợp lệ.");
        }
        payload.categoryId = categoryId.toString();
    }

    if ("imageKeys" in raw) {
        const seen = new Set<string>();
        payload.imageKeys = readArray(raw.imageKeys, "payload.imageKeys", 1, 9)
            .map((value, index) => {
                const field = `payload.imageKeys.${index}`;
                if (typeof value !== "string" || !IMAGE_KEY_PATTERN.test(value)) {
                    invalid(field, "Khóa ảnh sản phẩm không đúng định dạng.");
                }
                addUnique(seen, value, field);
                return value;
            });
    }

    return { expected, payload };
}

export async function validateSellerProductRevisionReferences(
    tx: Prisma.TransactionClient,
    target: Pick<SellerProductTarget, "productId" | "shopId">,
    payload: SellerProductRevisionPayload,
): Promise<void> {
    if (payload.categoryId !== undefined) {
        const category = await tx.category.findFirst({
            where: {
                id: BigInt(payload.categoryId),
                isLeaf: true,
                isActive: true,
            },
            select: { id: true },
        });

        if (!category) {
            throw new SellerProductError(
                400,
                "INVALID_PRODUCT_CATEGORY",
                "Vui lòng chọn danh mục lá đang hoạt động.",
            );
        }
    }

    if (payload.imageKeys === undefined) return;

    const currentImages = await tx.productImage.findMany({
        where: { productId: target.productId },
        select: { url: true },
    });

    const retainedKeys = new Set(
        currentImages.map(({ url }) => getDraftImageKey(url, target.shopId)),
    );

    const newKeys = payload.imageKeys.filter((key) => !retainedKeys.has(key));
    if (newKeys.length === 0) return;

    const availableCount = await tx.productImageUpload.count({
        where: {
            key: { in: newKeys },
            shopId: target.shopId,
            usedAt: null,
        },
    });

    if (availableCount !== newKeys.length) {
        throw new SellerProductError(
            400,
            "INVALID_PRODUCT_IMAGES",
            "Có ảnh không thuộc shop, không tồn tại hoặc đã được sử dụng.",
        );
    }
}