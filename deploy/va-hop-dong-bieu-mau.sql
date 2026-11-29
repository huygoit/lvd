-- Biểu mẫu Excel hợp đồng (nạp {{bien}} → form động).
CREATE TABLE IF NOT EXISTS "ContractTemplate" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "storedName" TEXT NOT NULL,
  "sheetName" TEXT NOT NULL DEFAULT 'Hợp đồng kinh tế',
  "kind" TEXT NOT NULL DEFAULT 'thi_cong',
  "active" BOOLEAN NOT NULL DEFAULT false,
  "note" TEXT NOT NULL DEFAULT '',
  "varsJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
