-- AlterTable
ALTER TABLE "user_addresses" ADD COLUMN     "is_pickup_address" BOOLEAN NOT NULL DEFAULT false;
-- Khởi tạo địa chỉ lấy hàng từ địa chỉ mặc định hiện có.
-- Chỉ thực hiện một lần khi áp dụng migration.
UPDATE "user_addresses" AS address
SET
    "is_pickup_address" = true,
    "updated_at" = CURRENT_TIMESTAMP
WHERE address."is_default" = true
  AND address."deleted_at" IS NULL
  AND EXISTS (
      SELECT 1
      FROM "shops" AS shop
      WHERE shop."owner_id" = address."user_id"
  );

-- Mỗi tài khoản có tối đa một địa chỉ lấy hàng chưa bị xóa.
CREATE UNIQUE INDEX "uq_user_addresses_active_pickup"
ON "user_addresses" ("user_id")
WHERE "is_pickup_address" = true
  AND "deleted_at" IS NULL;