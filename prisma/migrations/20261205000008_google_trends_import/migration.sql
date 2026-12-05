CREATE TABLE "google_trends_imports" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "importedBy" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "fileHash" TEXT NOT NULL,
  "contextHash" TEXT NOT NULL,
  "seed" TEXT NOT NULL,
  "region" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "listType" TEXT NOT NULL,
  "entryKind" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "rows" JSONB NOT NULL,
  "invalidRows" JSONB NOT NULL,
  "validCount" INTEGER NOT NULL,
  "invalidCount" INTEGER NOT NULL,
  "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "google_trends_imports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "google_trends_imports_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "google_trends_imports_workspaceId_fileHash_contextHash_key" ON "google_trends_imports"("workspaceId", "fileHash", "contextHash");
CREATE INDEX "google_trends_imports_workspaceId_listType_entryKind_importedAt_idx" ON "google_trends_imports"("workspaceId", "listType", "entryKind", "importedAt");
