import sharp from "sharp";

const MAX_INPUT_SIZE = 20 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000;
const MAX_OUTPUT_SIZE = 4 * 1024 * 1024;

export async function compressDeliveryProof(
    input: Buffer,
): Promise<Buffer> {
    if (input.length === 0 || input.length > MAX_INPUT_SIZE) {
        throw new Error("Ảnh giao hàng phải có dung lượng từ 1 byte đến 20 MB.");
    }

    const options = {
        limitInputPixels: MAX_INPUT_PIXELS,
        failOn: "error" as const,
    };

    const metadata = await sharp(input, options).metadata();

    if (
        !metadata.format ||
        !["jpeg", "png", "webp"].includes(metadata.format)
    ) {
        throw new Error("Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.");
    }

    if ((metadata.pages ?? 1) > 1) {
        throw new Error("Vui lòng chọn ảnh tĩnh.");
    }

    for (const quality of [85, 75, 65]) {
        const output = await sharp(input, options)
            .rotate()
            .resize({
                width: 2048,
                height: 2048,
                fit: "inside",
                withoutEnlargement: true,
            })
            .webp({ quality })
            .toBuffer();

        if (output.length <= MAX_OUTPUT_SIZE) {
            return output;
        }
    }

    throw new Error("Không thể giảm ảnh xuống dưới giới hạn 4 MB.");
}