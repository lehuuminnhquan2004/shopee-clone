-- CreateTable
CREATE TABLE "product_image_uploads" (
    "key" VARCHAR(255) NOT NULL,
    "shop_id" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "used_at" TIMESTAMPTZ(3),

    CONSTRAINT "product_image_uploads_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "idx_product_image_uploads_shop" ON "product_image_uploads"("shop_id", "created_at");

-- AddForeignKey
ALTER TABLE "product_image_uploads" ADD CONSTRAINT "product_image_uploads_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
