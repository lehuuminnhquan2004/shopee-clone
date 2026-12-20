CREATE INDEX "idx_products_search_text_trgm"
ON "products"
USING GIN ("search_text" gin_trgm_ops)
WHERE "status" = 'active'
  AND "deleted_at" IS NULL;