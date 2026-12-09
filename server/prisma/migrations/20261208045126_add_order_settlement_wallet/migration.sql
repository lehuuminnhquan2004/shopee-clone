-- CreateEnum
CREATE TYPE "SettlementSource" AS ENUM ('buyer', 'system');

-- CreateTable
CREATE TABLE "shop_wallets" (
    "shop_id" BIGINT NOT NULL,
    "balance" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "shop_wallets_pkey" PRIMARY KEY ("shop_id")
);

-- CreateTable
CREATE TABLE "order_settlements" (
    "id" BIGSERIAL NOT NULL,
    "order_id" BIGINT NOT NULL,
    "shop_id" BIGINT NOT NULL,
    "gross_amount" BIGINT NOT NULL,
    "fee_rate_bps" INTEGER NOT NULL,
    "platform_fee" BIGINT NOT NULL,
    "net_amount" BIGINT NOT NULL,
    "source" "SettlementSource" NOT NULL,
    "settled_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_settlements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_settlements_order_id_key" ON "order_settlements"("order_id");

-- CreateIndex
CREATE INDEX "idx_settlements_shop" ON "order_settlements"("shop_id", "settled_at", "id");

-- CreateIndex
CREATE INDEX "idx_orders_auto_complete" ON "orders"("status", "delivered_at", "id");

-- AddForeignKey
ALTER TABLE "shop_wallets" ADD CONSTRAINT "shop_wallets_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_settlements" ADD CONSTRAINT "order_settlements_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_settlements" ADD CONSTRAINT "order_settlements_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shop_wallets"
ADD CONSTRAINT "ck_shop_wallet_balance"
CHECK ("balance" >= 0);

ALTER TABLE "order_settlements"
ADD CONSTRAINT "ck_order_settlement_amounts"
CHECK (
    "gross_amount" >= 0
    AND "fee_rate_bps" BETWEEN 0 AND 10000
    AND "platform_fee" >= 0
    AND "platform_fee" <= "gross_amount"
    AND "net_amount" = "gross_amount" - "platform_fee"
);