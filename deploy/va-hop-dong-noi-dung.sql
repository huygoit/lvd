-- Snapshot nội dung hợp đồng kinh tế (biến mẫu + đợt thanh toán).
ALTER TABLE "Contract"
  ADD COLUMN IF NOT EXISTS "contentJson" JSONB NOT NULL DEFAULT '{}'::jsonb;
