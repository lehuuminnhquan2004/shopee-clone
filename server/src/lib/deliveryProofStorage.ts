import path from "node:path";
import { randomUUID } from "node:crypto";
import { mkdir, open, unlink } from "node:fs/promises";
import { DELIVERY_PROOF_DIR } from "../config/deliveryProof.js";

const PROOF_KEY_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/;

export function getDeliveryProofPath(fileKey: string): string {
    if (!PROOF_KEY_PATTERN.test(fileKey)) {
        throw new Error("Tên file ảnh bằng chứng không hợp lệ.");
    }

    return path.join(DELIVERY_PROOF_DIR, fileKey);
}

export async function removeDeliveryProofSafely(
    fileKey: string,
): Promise<void> {
    try {
        const absolutePath = getDeliveryProofPath(fileKey);

        await unlink(absolutePath);
    } catch (error) {
        if (
            error instanceof Error &&
            "code" in error &&
            error.code === "ENOENT"
        ) {
            return;
        }

        console.error("Không thể dọn ảnh bằng chứng:", fileKey, error);
    }
}

// Chỉ nhận buffer WebP đã được compressDeliveryProof xử lý.
export async function saveDeliveryProof(
    webpBuffer: Buffer,
): Promise<string> {
    if (
        webpBuffer.length === 0 ||
        webpBuffer.length > 4 * 1024 * 1024
    ) {
        throw new Error("Dung lượng ảnh bằng chứng không hợp lệ.");
    }

    await mkdir(DELIVERY_PROOF_DIR, { recursive: true });

    const fileKey = `${randomUUID()}.webp`;
    const absolutePath = getDeliveryProofPath(fileKey);

    // Chỉ tạo file mới, không ghi đè file đã tồn tại.
    const fileHandle = await open(absolutePath, "wx");

    try {
        try {
            await fileHandle.writeFile(webpBuffer);
        } finally {
            await fileHandle.close();
        }
    } catch (error) {
        // Đóng file trước khi dọn, phù hợp với Windows.
        await removeDeliveryProofSafely(fileKey);
        throw error;
    }

    return fileKey;
}