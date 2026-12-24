-- CreateEnum
CREATE TYPE "OrderReturnStatus" AS ENUM ('requested', 'awaiting_return', 'rejected', 'refunded');

-- CreateTable
CREATE TABLE "order_returns" (
    "id" BIGSERIAL NOT NULL,
    "order_id" BIGINT NOT NULL,
    "status" "OrderReturnStatus" NOT NULL DEFAULT 'requested',
    "reason" VARCHAR(500) NOT NULL,
    "reject_reason" VARCHAR(500),
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),

    CONSTRAINT "order_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buyer_wallets" (
    "user_id" BIGINT NOT NULL,
    "balance" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "buyer_wallets_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "buyer_wallet_refunds" (
    "id" BIGSERIAL NOT NULL,
    "return_id" BIGINT NOT NULL,
    "user_id" BIGINT NOT NULL,
    "amount" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "buyer_wallet_refunds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_returns_order_id_key" ON "order_returns"("order_id");

-- CreateIndex
CREATE INDEX "order_returns_status_requested_at_id_idx" ON "order_returns"("status", "requested_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "buyer_wallet_refunds_return_id_key" ON "buyer_wallet_refunds"("return_id");

-- CreateIndex
CREATE INDEX "buyer_wallet_refunds_user_id_created_at_id_idx" ON "buyer_wallet_refunds"("user_id", "created_at", "id");

-- AddForeignKey
ALTER TABLE "order_returns" ADD CONSTRAINT "order_returns_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buyer_wallets" ADD CONSTRAINT "buyer_wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buyer_wallet_refunds" ADD CONSTRAINT "buyer_wallet_refunds_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "order_returns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buyer_wallet_refunds" ADD CONSTRAINT "buyer_wallet_refunds_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "buyer_wallets"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
