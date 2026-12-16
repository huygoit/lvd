-- Neo dòng gia công vào hạng mục hợp đồng khách.
ALTER TABLE "FabricationLine" ADD COLUMN IF NOT EXISTS "contractLineId" TEXT;

CREATE INDEX IF NOT EXISTS "FabricationLine_contractLineId_idx" ON "FabricationLine"("contractLineId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'FabricationLine_contractLineId_fkey'
  ) THEN
    ALTER TABLE "FabricationLine"
      ADD CONSTRAINT "FabricationLine_contractLineId_fkey"
      FOREIGN KEY ("contractLineId") REFERENCES "ContractLine"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
