-- Đổi kiểu cột, giữ dữ liệu
ALTER TABLE "order_returns"
  ALTER COLUMN "handover_method" TYPE "HandoverMethod"
  USING (
    CASE "handover_method"::text
      WHEN 'carrier_pickup' THEN 'pickup'
      ELSE "handover_method"::text
    END
  )::"HandoverMethod";

-- Xóa enum cũ
DROP TYPE "ReturnHandoverMethod";