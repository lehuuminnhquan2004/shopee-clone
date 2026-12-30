-- CreateEnum
CREATE TYPE "ProductRevisionStatus" AS ENUM ('pending', 'approved', 'rejected', 'withdrawn');

-- CreateTable
CREATE TABLE "product_revisions" (
    "id" BIGSERIAL NOT NULL,
    "product_id" BIGINT NOT NULL,
    "status" "ProductRevisionStatus" NOT NULL DEFAULT 'pending',
    "version" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "rejection_reason" VARCHAR(500),
    "reviewed_by_id" BIGINT,
    "reviewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_product_revisions_status_updated" ON "product_revisions"("status", "updated_at", "id");

-- CreateIndex
CREATE INDEX "idx_product_revisions_product" ON "product_revisions"("product_id", "id");

-- AddForeignKey
ALTER TABLE "product_revisions" ADD CONSTRAINT "product_revisions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_revisions" ADD CONSTRAINT "product_revisions_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "uq_product_revisions_pending_product"
ON "product_revisions" ("product_id")
WHERE "status" = 'pending';

ALTER TABLE "product_revisions"
ADD CONSTRAINT "product_revisions_version_positive_check"
CHECK ("version" >= 1);

ALTER TABLE "product_revisions"
ADD CONSTRAINT "product_revisions_rejection_reason_check"
CHECK (
    "status" <> 'rejected'
    OR NULLIF(BTRIM("rejection_reason"), '') IS NOT NULL
);