import path from "node:path";
import { UPLOAD_DIR } from "./upload.js";

export const DELIVERY_PROOF_DIR = path.resolve(
    process.env.DELIVERY_PROOF_DIR ??
        path.join(process.cwd(), "private-uploads", "delivery-proofs"),
);

// Không cho cấu hình ảnh bằng chứng nằm trong thư mục public.
const relativeToPublicUploads = path.relative(
    UPLOAD_DIR,
    DELIVERY_PROOF_DIR,
);

const isInsidePublicUploads =
    relativeToPublicUploads === "" ||
    (
        relativeToPublicUploads !== ".." &&
        !relativeToPublicUploads.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relativeToPublicUploads)
    );

if (isInsidePublicUploads) {
    throw new Error(
        "DELIVERY_PROOF_DIR phải nằm ngoài thư mục UPLOAD_DIR công khai.",
    );
}