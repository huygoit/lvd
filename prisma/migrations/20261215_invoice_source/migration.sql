-- Gắn hóa đơn với chứng từ nguồn (đơn mua / HĐ gia công / vận chuyển / HĐ khách).
ALTER TABLE "ProjectInvoice" ADD COLUMN IF NOT EXISTS "sourceKind" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ProjectInvoice" ADD COLUMN IF NOT EXISTS "sourceId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ProjectInvoice" ADD COLUMN IF NOT EXISTS "sourceLabel" TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "ProjectInvoice_sourceKind_sourceId_idx"
  ON "ProjectInvoice"("sourceKind", "sourceId");
