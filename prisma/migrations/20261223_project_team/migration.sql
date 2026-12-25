-- Team thi công gắn với từng công trình: nhân viên nội bộ hoặc đội khoán.
CREATE TABLE IF NOT EXISTS "ProjectTeamMember" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL,
  "kind" TEXT NOT NULL,
  "staffId" TEXT,
  "partnerId" TEXT,
  "role" TEXT NOT NULL,
  "startedOn" TEXT NOT NULL DEFAULT '',
  "endedOn" TEXT NOT NULL DEFAULT '',
  "note" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProjectTeamMember_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ProjectTeamMember_projectId_idx" ON "ProjectTeamMember"("projectId");
CREATE INDEX IF NOT EXISTS "ProjectTeamMember_staffId_idx" ON "ProjectTeamMember"("staffId");
CREATE INDEX IF NOT EXISTS "ProjectTeamMember_partnerId_idx" ON "ProjectTeamMember"("partnerId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProjectTeamMember_projectId_fkey'
  ) THEN
    ALTER TABLE "ProjectTeamMember"
      ADD CONSTRAINT "ProjectTeamMember_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProjectTeamMember_staffId_fkey'
  ) THEN
    ALTER TABLE "ProjectTeamMember"
      ADD CONSTRAINT "ProjectTeamMember_staffId_fkey"
      FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProjectTeamMember_partnerId_fkey'
  ) THEN
    ALTER TABLE "ProjectTeamMember"
      ADD CONSTRAINT "ProjectTeamMember_partnerId_fkey"
      FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
