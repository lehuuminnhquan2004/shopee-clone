import multer from "multer";
import type { RequestHandler } from "express";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

const receiveImages = multer({
    storage: multer.memoryStorage(),
    limits: {
        files: 3,
        fileSize: 5 * 1024 * 1024,
        fields: 2,
        fieldSize: 8 * 1024,
    },
    fileFilter: (_req, file, callback) => {
        if (!allowedTypes.has(file.mimetype)) {
            callback(new Error("Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP."));
            return;
        }

        callback(null, true);
    },
}).array("images", 3);

export const uploadReviewImages: RequestHandler = (req, res, next) => {
    receiveImages(req, res, (error: unknown) => {
        if (!error) {
            next();
            return;
        }

        if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
            res.status(413).json({
                code: "REVIEW_IMAGE_TOO_LARGE",
                message: "Mỗi ảnh đánh giá tối đa 5 MB.",
            });
            return;
        }

        res.status(400).json({
            code: "INVALID_REVIEW_UPLOAD",
            message: "Chỉ gửi tối đa 3 ảnh JPEG, PNG hoặc WebP qua trường images.",
        });
    });
};