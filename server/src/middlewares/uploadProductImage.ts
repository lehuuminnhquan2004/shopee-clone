import multer from "multer";
import type { NextFunction, Request, Response } from "express";

const ALLOWED_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
]);

export const productImageUploader = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 20 * 1024 * 1024,
        files: 1,
        fields: 0,
        parts: 1,
    },
    fileFilter: (_req, file, callback) => {
        callback(null, ALLOWED_TYPES.has(file.mimetype));
    },
});

export function uploadProductImageError(
    error: unknown,
    _req: Request,
    res: Response,
    next: NextFunction,
): void {
    if (res.headersSent) {
        next(error);
        return;
    }

    if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
            res.status(413).json({
                code: "PRODUCT_IMAGE_TOO_LARGE",
                message: "Ảnh sản phẩm không được vượt quá 20 MB.",
            });
            return;
        }

        res.status(400).json({
            code: "INVALID_PRODUCT_IMAGE_UPLOAD",
            message: "Vui lòng gửi đúng một file trong field image.",
        });
        return;
    }

    console.error("Product image upload failed:", error);
    res.status(500).json({
        code: "PRODUCT_IMAGE_UPLOAD_FAILED",
        message: "Không thể tải ảnh sản phẩm lên. Vui lòng thử lại.",
    });
}