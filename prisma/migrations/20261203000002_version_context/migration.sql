ALTER TABLE "brief_versions" ADD COLUMN "source" JSONB;
UPDATE "brief_versions" AS b
SET "source" = jsonb_build_object('concept', p."concept", 'segment', p."segment", 'priorities', p."priorities")
FROM "projects" AS p WHERE p.id = b."projectId";
ALTER TABLE "brief_versions" ALTER COLUMN "source" SET NOT NULL;

ALTER TABLE "formula_versions" ADD COLUMN "batchGrams" INTEGER, ADD COLUMN "bottleGrams" INTEGER;
UPDATE "formula_versions" AS f
SET "batchGrams" = COALESCE((f."rationale"#>>'{constraints,batchGrams}')::integer, p."batchGrams"),
    "bottleGrams" = COALESCE((f."rationale"#>>'{constraints,bottleGrams}')::integer, p."bottleGrams")
FROM "projects" AS p WHERE p.id = f."projectId";
ALTER TABLE "formula_versions" ALTER COLUMN "batchGrams" SET NOT NULL, ALTER COLUMN "bottleGrams" SET NOT NULL;
ALTER TABLE "formula_versions" ADD CONSTRAINT "formula_version_valid_sizes"
CHECK ("bottleGrams" > 0 AND "batchGrams" >= "bottleGrams");

DROP INDEX "pair_assignments_inviteId_idx";
CREATE UNIQUE INDEX "pair_assignments_inviteId_pairId_key" ON "pair_assignments"("inviteId", "pairId");
