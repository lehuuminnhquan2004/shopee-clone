-- AlterTable
ALTER TABLE "shipments" ALTER COLUMN "order_id" DROP NOT NULL;

ALTER TABLE "shipments"
  ADD CONSTRAINT "shipments_direction_link_check" CHECK (
    ("direction" = 'delivery' AND "order_id" IS NOT NULL AND "return_id" IS NULL)
    OR
    ("direction" <> 'delivery' AND "order_id" IS NULL AND "return_id" IS NOT NULL)
  );