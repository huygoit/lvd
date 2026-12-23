-- Mẫu hợp đồng do khách đưa, gắn từng hợp đồng.
ALTER TABLE "Contract" ADD COLUMN IF NOT EXISTS "customerTemplateFileName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Contract" ADD COLUMN IF NOT EXISTS "customerTemplateKind" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Contract" ADD COLUMN IF NOT EXISTS "customerTemplateStore" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Contract" ADD COLUMN IF NOT EXISTS "customerTemplateKey" TEXT NOT NULL DEFAULT '';
