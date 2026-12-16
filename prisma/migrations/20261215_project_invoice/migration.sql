-- Sổ hóa đơn đầu vào / đầu ra theo công trình.
CREATE TABLE IF NOT EXISTS "ProjectInvoice" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "invoiceNo" TEXT NOT NULL DEFAULT '',
  "series" TEXT NOT NULL DEFAULT '',
  "issuedOn" TEXT NOT NULL,
  "partyName" TEXT NOT NULL DEFAULT '',
  "taxCode" TEXT NOT NULL DEFAULT '',
  "content" TEXT NOT NULL DEFAULT '',
  "amountPreTax" BIGINT NOT NULL,
  "vatAmount" BIGINT NOT NULL,
  "amountWithTax" BIGINT NOT NULL,
  "matchStatus" TEXT NOT NULL DEFAULT 'chua_doi_chieu',
  "matchNote" TEXT NOT NULL DEFAULT '',
  "note" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ProjectInvoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ProjectInvoice_code_key" ON "ProjectInvoice"("code");
CREATE INDEX IF NOT EXISTS "ProjectInvoice_projectId_idx" ON "ProjectInvoice"("projectId");
CREATE INDEX IF NOT EXISTS "ProjectInvoice_kind_idx" ON "ProjectInvoice"("kind");
CREATE INDEX IF NOT EXISTS "ProjectInvoice_issuedOn_idx" ON "ProjectInvoice"("issuedOn");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProjectInvoice_projectId_fkey'
  ) THEN
    ALTER TABLE "ProjectInvoice"
      ADD CONSTRAINT "ProjectInvoice_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "Project"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
