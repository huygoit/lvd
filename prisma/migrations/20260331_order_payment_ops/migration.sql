-- Đợt chi vận hành theo đơn đặt hàng (chi cho NCC).
CREATE TABLE IF NOT EXISTS "OrderPayment" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "percent" INTEGER,
  "amount" INTEGER,
  "formTemplate" TEXT NOT NULL DEFAULT 'tam_ung',
  "status" TEXT NOT NULL DEFAULT 'chua_chi',
  "paidOn" TEXT NOT NULL DEFAULT '',
  "paidBy" TEXT NOT NULL DEFAULT '',
  "note" TEXT NOT NULL DEFAULT '',
  "sortOrder" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderPayment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "OrderPayment_orderId_idx" ON "OrderPayment"("orderId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'OrderPayment_orderId_fkey'
  ) THEN
    ALTER TABLE "OrderPayment"
      ADD CONSTRAINT "OrderPayment_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "ProjectOrder"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "OrderPaymentFile" (
  "id" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'pdf',
  "store" TEXT NOT NULL DEFAULT 'may_chu',
  "storageKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderPaymentFile_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "OrderPaymentFile_paymentId_idx" ON "OrderPaymentFile"("paymentId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'OrderPaymentFile_paymentId_fkey'
  ) THEN
    ALTER TABLE "OrderPaymentFile"
      ADD CONSTRAINT "OrderPaymentFile_paymentId_fkey"
      FOREIGN KEY ("paymentId") REFERENCES "OrderPayment"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
