-- Mốc tỷ lệ tiến độ gia công / thanh quyết toán theo công trình.
CREATE TABLE IF NOT EXISTS "ProjectProgressMark" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "stageKey" TEXT NOT NULL,
  "ratioBps" INTEGER NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "reportedOn" TEXT NOT NULL DEFAULT '',
  "reporterId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProjectProgressMark_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ProjectProgressMark_projectId_stageKey_idx"
  ON "ProjectProgressMark"("projectId", "stageKey");

CREATE INDEX IF NOT EXISTS "ProjectProgressMark_createdAt_idx"
  ON "ProjectProgressMark"("createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProjectProgressMark_projectId_fkey'
  ) THEN
    ALTER TABLE "ProjectProgressMark"
      ADD CONSTRAINT "ProjectProgressMark_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
