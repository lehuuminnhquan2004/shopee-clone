import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { NextFunction, Request, Response } from "express";
import { UPLOAD_DIR } from "../config/upload.js";
import { compressDeliveryProof } from "../lib/compressDeliveryProof.js";
import { prisma } from "../lib/prisma.js";
import { toPublicUrl } from "../lib/uploadUrl.js";

export async function uploadProductImage(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    const file = req.file;

    if (!file) {
        res.status(400).json({
            code: "PRODUCT_IMAGE_REQUIRED",
            message: "Vui lòng gửi một ảnh JPEG, PNG hoặc WebP qua field image.",
        });
        return;
    }

    let webpBuffer: Buffer;

    try {
        webpBuffer = await compressDeliveryProof(file.buffer);
    } catch {
        res.status(400).json({
            code: "INVALID_PRODUCT_IMAGE",
            message: "Ảnh không hợp lệ hoặc không thể chuyển sang WebP.",
        });
        return;
    }

    const shopId: bigint = res.locals.shopId;
    const filename = `${randomUUID()}.webp`;
    const key = `shops/${shopId}/products/${filename}`;
    const folder = path.join(
        UPLOAD_DIR,
        "shops",
        shopId.toString(),
        "products",
    );

    try {
        await mkdir(folder, { recursive: true });
        await writeFile(path.join(folder, filename), webpBuffer, {
            flag: "wx",
        });

        await prisma.productImageUpload.create({
            data: { key, shopId },
        });

        res.status(201).json({
            key,
            url: toPublicUrl(key),
        });
    } catch (error) {
        console.error("Could not save product image:", { key, error });
        next(error);
    }
}