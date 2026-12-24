-- This is an empty migration.
ALTER TABLE "buyer_wallets"
  ADD CONSTRAINT "buyer_wallets_balance_check" CHECK ("balance" >= 0);

ALTER TABLE "buyer_wallet_refunds"
  ADD CONSTRAINT "buyer_wallet_refunds_amount_check" CHECK ("amount" > 0);

ALTER TABLE "order_returns"
  ADD CONSTRAINT "order_returns_reject_reason_check"
  CHECK ("status" <> 'rejected' OR "reject_reason" IS NOT NULL);