-- Đợt chi vận hành theo hợp đồng gia công.
CREATE TABLE IF NOT EXISTS "FabricationPayment" (
  "id" TEXT NOT NULL,
  "contractId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "percent" INTEGER,
  "amount" INTEGER,
  "formTemplate" TEXT NOT NULL DEFAULT 'tam_ung',
  "status" TEXT NOT NULL DEFAULT 'chua_chi',
  "paidOn" TEXT NOT NULL DEFAULT '',
  "payerId" TEXT NOT NULL DEFAULT '',
  "note" TEXT NOT NULL DEFAULT '',
  "sortOrder" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FabricationPayment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "FabricationPayment_contractId_idx" ON "FabricationPayment"("contractId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'FabricationPayment_contractId_fkey'
  ) THEN
    ALTER TABLE "FabricationPayment"
      ADD CONSTRAINT "FabricationPayment_contractId_fkey"
      FOREIGN KEY ("contractId") REFERENCES "FabricationContract"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "FabricationPaymentFile" (
  "id" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'pdf',
  "store" TEXT NOT NULL DEFAULT 'may_chu',
  "storageKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FabricationPaymentFile_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "FabricationPaymentFile_paymentId_idx" ON "FabricationPaymentFile"("paymentId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'FabricationPaymentFile_paymentId_fkey'
  ) THEN
    ALTER TABLE "FabricationPaymentFile"
      ADD CONSTRAINT "FabricationPaymentFile_paymentId_fkey"
      FOREIGN KEY ("paymentId") REFERENCES "FabricationPayment"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
