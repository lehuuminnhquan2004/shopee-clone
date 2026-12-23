import { randomUUID } from "node:crypto";
import { mkdir, open, unlink } from "node:fs/promises";
import path from "node:path";
import { UPLOAD_DIR } from "../config/upload.js";
import { compressDeliveryProof } from "./compressDeliveryProof.js";

type StoredReviewImage = {
    key: string;
    filePath: string;
};

export class InvalidReviewImageError extends Error {}

export async function removeStoredReviewImages(
    images: StoredReviewImage[],
): Promise<void> {
    for (const image of images) {
        try {
            await unlink(image.filePath);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
                console.error("Không thể dọn ảnh đánh giá:", image.key, error);
            }
        }
    }
}

export async function storeReviewImages(
    files: Express.Multer.File[],
): Promise<StoredReviewImage[]> {
    if (files.length === 0) return [];

    const buffers: Buffer[] = [];
    for (const file of files) {
        try {
            buffers.push(await compressDeliveryProof(file.buffer));
        } catch {
            throw new InvalidReviewImageError(
                "Có ảnh không hợp lệ hoặc không thể chuyển sang WebP.",
            );
        }
    }

    const folder = path.join(UPLOAD_DIR, "reviews");
    const storedImages: StoredReviewImage[] = [];

    try {
        await mkdir(folder, { recursive: true });

        for (const buffer of buffers) {
            const filename = `${randomUUID()}.webp`;
            const filePath = path.join(folder, filename);
            const file = await open(filePath, "wx");

            storedImages.push({ key: `reviews/${filename}`, filePath });

            try {
                await file.writeFile(buffer);
            } finally {
                await file.close();
            }
        }

        return storedImages;
    } catch (error) {
        await removeStoredReviewImages(storedImages);
        throw error;
    }
}