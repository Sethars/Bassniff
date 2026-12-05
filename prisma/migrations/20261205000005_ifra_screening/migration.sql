-- CreateEnum
CREATE TYPE "IfraBasis" AS ENUM ('FINISHED', 'CONCENTRATE');

-- CreateEnum
CREATE TYPE "IfraStatus" AS ENUM ('PASS', 'REVIEW', 'REJECT');

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "ifraBasis" "IfraBasis",
ADD COLUMN     "ifraDilutionBps" INTEGER,
ADD COLUMN     "ifraProposalReport" JSONB;

-- AlterTable
ALTER TABLE "materials" ADD COLUMN     "ifraProfile" JSONB;

-- AlterTable
ALTER TABLE "formula_versions" ADD COLUMN     "ifraBasis" "IfraBasis",
ADD COLUMN     "ifraDilutionBps" INTEGER;

-- CreateTable
CREATE TABLE "ifra_rule_sets" (
    "version" TEXT NOT NULL,
    "manifest" JSONB NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ifra_rule_sets_pkey" PRIMARY KEY ("version")
);

-- CreateTable
CREATE TABLE "ifra_screenings" (
    "id" TEXT NOT NULL,
    "formulaId" TEXT NOT NULL,
    "ruleSetVersion" TEXT,
    "status" "IfraStatus" NOT NULL,
    "category" INTEGER NOT NULL,
    "report" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ifra_screenings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ifra_screenings_formulaId_createdAt_idx" ON "ifra_screenings"("formulaId", "createdAt");

-- AddForeignKey
ALTER TABLE "ifra_screenings" ADD CONSTRAINT "ifra_screenings_formulaId_fkey" FOREIGN KEY ("formulaId") REFERENCES "formula_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ifra_screenings" ADD CONSTRAINT "ifra_screenings_ruleSetVersion_fkey" FOREIGN KEY ("ruleSetVersion") REFERENCES "ifra_rule_sets"("version") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "projects" ADD CONSTRAINT "project_ifra_dilution_valid"
  CHECK ("ifraDilutionBps" IS NULL OR ("ifraBasis" IS NOT DISTINCT FROM 'CONCENTRATE'::"IfraBasis" AND "ifraDilutionBps" BETWEEN 1 AND 10000));
ALTER TABLE "formula_versions" ADD CONSTRAINT "formula_ifra_dilution_valid"
  CHECK ("ifraDilutionBps" IS NULL OR ("ifraBasis" IS NOT DISTINCT FROM 'CONCENTRATE'::"IfraBasis" AND "ifraDilutionBps" BETWEEN 1 AND 10000));
ALTER TABLE "ifra_screenings" ADD CONSTRAINT "ifra_screening_category_4" CHECK ("category" = 4);

-- Seed compositions and costs already describe the complete product including solvent.
UPDATE "projects" SET "ifraBasis" = 'FINISHED' WHERE id = 'demo-senja' AND "workspaceId" = 'demo-bassniff';
UPDATE "formula_versions" SET "ifraBasis" = 'FINISHED'
  WHERE id IN ('demo-formula-0','demo-formula-1','demo-formula-2') AND "projectId" = 'demo-senja';
