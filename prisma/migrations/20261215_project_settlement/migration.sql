-- Bảng quyết toán công trình (dòng độc lập với hạng mục).
CREATE TABLE IF NOT EXISTS "ProjectSettlementLine" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'item',
  "symbol" TEXT NOT NULL DEFAULT '',
  "name" TEXT NOT NULL,
  "spec" TEXT NOT NULL DEFAULT '',
  "unit" TEXT NOT NULL DEFAULT 'bộ',
  "widthMm" INTEGER,
  "heightMm" INTEGER,
  "quantity" INTEGER NOT NULL DEFAULT 0,
  "quantityMilli" INTEGER NOT NULL DEFAULT 0,
  "unitPrice" INTEGER NOT NULL DEFAULT 0,
  "accessories" JSONB NOT NULL DEFAULT '[]',
  "note" TEXT NOT NULL DEFAULT '',
  "sourceItemId" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProjectSettlementLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ProjectSettlementLine_projectId_sortOrder_key"
  ON "ProjectSettlementLine"("projectId", "sortOrder");

CREATE INDEX IF NOT EXISTS "ProjectSettlementLine_projectId_idx"
  ON "ProjectSettlementLine"("projectId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProjectSettlementLine_projectId_fkey'
  ) THEN
    ALTER TABLE "ProjectSettlementLine"
      ADD CONSTRAINT "ProjectSettlementLine_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
