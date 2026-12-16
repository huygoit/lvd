-- Đối tác vận tải và cước phí trên phiếu giao hàng.
ALTER TABLE "StockSlip" ADD COLUMN IF NOT EXISTS "carrierId" TEXT;
ALTER TABLE "StockSlip" ADD COLUMN IF NOT EXISTS "freightAmount" BIGINT;

CREATE INDEX IF NOT EXISTS "StockSlip_carrierId_idx" ON "StockSlip"("carrierId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'StockSlip_carrierId_fkey'
  ) THEN
    ALTER TABLE "StockSlip"
      ADD CONSTRAINT "StockSlip_carrierId_fkey"
      FOREIGN KEY ("carrierId") REFERENCES "Partner"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
