-- AlterTable
ALTER TABLE "product_image_uploads" ADD COLUMN     "cleanup_after" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "idx_product_image_uploads_cleanup_after" ON "product_image_uploads"("cleanup_after");
