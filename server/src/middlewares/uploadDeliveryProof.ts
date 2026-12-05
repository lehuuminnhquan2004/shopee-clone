import multer from "multer";
import type {
    Request,
    Response,
    NextFunction,
} from "express";

const ALLOWED_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
]);

export const deliveryProofUploader = multer({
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

export function uploadDeliveryProofError(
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
                code: "PROOF_IMAGE_TOO_LARGE",
                message: "Ảnh giao hàng không được vượt quá 20 MB.",
            });
            return;
        }

        res.status(400).json({
            code: "INVALID_PROOF_UPLOAD",
            message:
                "Chỉ gửi một ảnh bằng field proofImage, " +
                "không kèm trường dữ liệu khác.",
        });
        return;
    }

    console.error("Upload ảnh giao hàng thất bại:", error);

    res.status(500).json({
        code: "PROOF_UPLOAD_FAILED",
        message: "Không thể tiếp nhận ảnh giao hàng.",
    });
}