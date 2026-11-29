-- Đợt thanh toán vận hành HĐ: % / biểu mẫu / trạng thái / chứng từ.
ALTER TABLE "ContractPayment" ADD COLUMN IF NOT EXISTS "percent" INTEGER;
ALTER TABLE "ContractPayment" ADD COLUMN IF NOT EXISTS "formTemplate" TEXT NOT NULL DEFAULT 'de_nghi_tam_ung';
ALTER TABLE "ContractPayment" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'chua_thu';
ALTER TABLE "ContractPayment" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "ContractPayment" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Migrate % cũ (percentBps) → percent nếu cột percentBps còn.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ContractPayment' AND column_name = 'percentBps'
  ) THEN
    UPDATE "ContractPayment"
    SET "percent" = CASE
      WHEN "percentBps" IS NULL THEN NULL
      WHEN "percentBps" > 100 THEN ROUND("percentBps" / 100.0)
      ELSE "percentBps"
    END
    WHERE "percent" IS NULL;
    ALTER TABLE "ContractPayment" DROP COLUMN IF EXISTS "percentBps";
  END IF;
END $$;

ALTER TABLE "ContractPayment" DROP COLUMN IF EXISTS "basis";

CREATE TABLE IF NOT EXISTS "ContractPaymentFile" (
  "id" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'pdf',
  "store" TEXT NOT NULL DEFAULT 'may_chu',
  "storageKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContractPaymentFile_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ContractPaymentFile_paymentId_idx" ON "ContractPaymentFile"("paymentId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ContractPaymentFile_paymentId_fkey'
  ) THEN
    ALTER TABLE "ContractPaymentFile"
      ADD CONSTRAINT "ContractPaymentFile_paymentId_fkey"
      FOREIGN KEY ("paymentId") REFERENCES "ContractPayment"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
