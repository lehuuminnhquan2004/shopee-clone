/*
  Warnings:

  - A unique constraint covering the columns `[shop_id,sku]` on the table `product_models` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[id,shop_id]` on the table `products` will be added. If there are existing duplicate values, this will fail.

*/

BEGIN;
-- DropForeignKey
ALTER TABLE "product_models" DROP CONSTRAINT "product_models_product_id_fkey";

-- DropIndex
DROP INDEX "uq_models_sku";

-- AlterTable
ALTER TABLE "product_models" ADD COLUMN     "gtin" VARCHAR(14),
ADD COLUMN     "shop_id" BIGINT;

UPDATE "product_models" AS m
SET "shop_id" = p."shop_id"
FROM "products" AS p
WHERE m."product_id" = p."id";

ALTER TABLE "product_models"
ALTER COLUMN "shop_id" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "uq_models_shop_sku" ON "product_models"("shop_id", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "uq_products_id_shop" ON "products"("id", "shop_id");

-- AddForeignKey
ALTER TABLE "product_models" ADD CONSTRAINT "product_models_product_id_shop_id_fkey" FOREIGN KEY ("product_id", "shop_id") REFERENCES "products"("id", "shop_id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
