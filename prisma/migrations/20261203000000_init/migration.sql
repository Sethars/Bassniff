-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'PERFUMER');

-- CreateEnum
CREATE TYPE "Choice" AS ENUM ('FIRST', 'SECOND', 'TIE', 'ABSTAIN');

-- CreateEnum
CREATE TYPE "RecommendationState" AS ENUM ('PENDING', 'APPROVED', 'DEFERRED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_accounts" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auth_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_verifications" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auth_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspaces" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_memberships" (
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "Role" NOT NULL,

    CONSTRAINT "workspace_memberships_pkey" PRIMARY KEY ("workspaceId","userId")
);

-- CreateTable
CREATE TABLE "project_assignments" (
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "project_assignments_pkey" PRIMARY KEY ("projectId","userId")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "concept" TEXT NOT NULL,
    "segment" TEXT NOT NULL,
    "priorities" TEXT NOT NULL,
    "budget" DECIMAL(12,2) NOT NULL,
    "bottleGrams" INTEGER NOT NULL,
    "batchGrams" INTEGER NOT NULL,
    "finalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brief_versions" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "profile" JSONB NOT NULL,
    "method" TEXT NOT NULL,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "ownerReviewedBy" TEXT,
    "ownerReviewedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brief_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "materials" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "pricePerKg" DECIMAL(12,2) NOT NULL,
    "stockGrams" DECIMAL(12,3) NOT NULL,
    "maxBps" INTEGER NOT NULL,
    "tags" JSONB NOT NULL,

    CONSTRAINT "materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_materials" (
    "projectId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "maxBps" INTEGER NOT NULL,

    CONSTRAINT "project_materials_pkey" PRIMARY KEY ("projectId","materialId")
);

-- CreateTable
CREATE TABLE "formula_versions" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "briefId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "parentId" TEXT,
    "costPerBottle" DECIMAL(12,2) NOT NULL,
    "batchCost" DECIMAL(12,2) NOT NULL,
    "method" TEXT NOT NULL,
    "rationale" JSONB NOT NULL,
    "mixedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "formula_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formula_ingredients" (
    "formulaId" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "bps" INTEGER NOT NULL,

    CONSTRAINT "formula_ingredients_pkey" PRIMARY KEY ("formulaId","materialId")
);

-- CreateTable
CREATE TABLE "sensory_evaluations" (
    "id" TEXT NOT NULL,
    "formulaId" TEXT NOT NULL,
    "evaluatorId" TEXT NOT NULL,
    "scores" JSONB NOT NULL,
    "notes" TEXT NOT NULL,
    "loss" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sensory_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_sessions" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "budget" INTEGER NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "physical_samples" (
    "id" TEXT NOT NULL,
    "formulaId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "code" TEXT NOT NULL,

    CONSTRAINT "physical_samples_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_rounds" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "recommendationId" TEXT,

    CONSTRAINT "test_rounds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "round_pairs" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "sampleAId" TEXT NOT NULL,
    "sampleBId" TEXT NOT NULL,
    "quota" INTEGER NOT NULL,

    CONSTRAINT "round_pairs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tester_invites" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "limit" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tester_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pair_assignments" (
    "id" TEXT NOT NULL,
    "inviteId" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "pairId" TEXT NOT NULL,
    "firstId" TEXT NOT NULL,
    "secondId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pair_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_responses" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "choice" "Choice" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "allocation_recommendations" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "state" "RecommendationState" NOT NULL DEFAULT 'PENDING',
    "method" TEXT NOT NULL,
    "input" JSONB NOT NULL,
    "proposed" JSONB NOT NULL,
    "applied" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "allocation_recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "auth_sessions_token_key" ON "auth_sessions"("token");

-- CreateIndex
CREATE INDEX "auth_sessions_userId_idx" ON "auth_sessions"("userId");

-- CreateIndex
CREATE INDEX "auth_accounts_userId_idx" ON "auth_accounts"("userId");

-- CreateIndex
CREATE INDEX "auth_verifications_identifier_idx" ON "auth_verifications"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "projects_finalId_key" ON "projects"("finalId");

-- CreateIndex
CREATE INDEX "projects_workspaceId_idx" ON "projects"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "brief_versions_projectId_version_key" ON "brief_versions"("projectId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "materials_workspaceId_name_key" ON "materials"("workspaceId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "formula_versions_projectId_label_version_key" ON "formula_versions"("projectId", "label", "version");

-- CreateIndex
CREATE INDEX "test_sessions_projectId_idx" ON "test_sessions"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "physical_samples_sessionId_code_key" ON "physical_samples"("sessionId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "physical_samples_sessionId_formulaId_key" ON "physical_samples"("sessionId", "formulaId");

-- CreateIndex
CREATE UNIQUE INDEX "test_rounds_recommendationId_key" ON "test_rounds"("recommendationId");

-- CreateIndex
CREATE UNIQUE INDEX "test_rounds_sessionId_number_key" ON "test_rounds"("sessionId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "round_pairs_roundId_sampleAId_sampleBId_key" ON "round_pairs"("roundId", "sampleAId", "sampleBId");

-- CreateIndex
CREATE UNIQUE INDEX "tester_invites_tokenHash_key" ON "tester_invites"("tokenHash");

-- CreateIndex
CREATE INDEX "pair_assignments_inviteId_idx" ON "pair_assignments"("inviteId");

-- CreateIndex
CREATE INDEX "pair_assignments_pairId_idx" ON "pair_assignments"("pairId");

-- CreateIndex
CREATE UNIQUE INDEX "test_responses_assignmentId_key" ON "test_responses"("assignmentId");

-- CreateIndex
CREATE INDEX "allocation_recommendations_sessionId_idx" ON "allocation_recommendations"("sessionId");

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_accounts" ADD CONSTRAINT "auth_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_memberships" ADD CONSTRAINT "workspace_memberships_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_memberships" ADD CONSTRAINT "workspace_memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_assignments" ADD CONSTRAINT "project_assignments_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_assignments" ADD CONSTRAINT "project_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_finalId_fkey" FOREIGN KEY ("finalId") REFERENCES "formula_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brief_versions" ADD CONSTRAINT "brief_versions_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_materials" ADD CONSTRAINT "project_materials_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_materials" ADD CONSTRAINT "project_materials_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formula_versions" ADD CONSTRAINT "formula_versions_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formula_versions" ADD CONSTRAINT "formula_versions_briefId_fkey" FOREIGN KEY ("briefId") REFERENCES "brief_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formula_versions" ADD CONSTRAINT "formula_versions_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "formula_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formula_ingredients" ADD CONSTRAINT "formula_ingredients_formulaId_fkey" FOREIGN KEY ("formulaId") REFERENCES "formula_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formula_ingredients" ADD CONSTRAINT "formula_ingredients_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sensory_evaluations" ADD CONSTRAINT "sensory_evaluations_formulaId_fkey" FOREIGN KEY ("formulaId") REFERENCES "formula_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sensory_evaluations" ADD CONSTRAINT "sensory_evaluations_evaluatorId_fkey" FOREIGN KEY ("evaluatorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_sessions" ADD CONSTRAINT "test_sessions_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_samples" ADD CONSTRAINT "physical_samples_formulaId_fkey" FOREIGN KEY ("formulaId") REFERENCES "formula_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_samples" ADD CONSTRAINT "physical_samples_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_rounds" ADD CONSTRAINT "test_rounds_recommendationId_fkey" FOREIGN KEY ("recommendationId") REFERENCES "allocation_recommendations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_rounds" ADD CONSTRAINT "test_rounds_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_pairs" ADD CONSTRAINT "round_pairs_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "test_rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_pairs" ADD CONSTRAINT "round_pairs_sampleAId_fkey" FOREIGN KEY ("sampleAId") REFERENCES "physical_samples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_pairs" ADD CONSTRAINT "round_pairs_sampleBId_fkey" FOREIGN KEY ("sampleBId") REFERENCES "physical_samples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tester_invites" ADD CONSTRAINT "tester_invites_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pair_assignments" ADD CONSTRAINT "pair_assignments_inviteId_fkey" FOREIGN KEY ("inviteId") REFERENCES "tester_invites"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pair_assignments" ADD CONSTRAINT "pair_assignments_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "test_rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pair_assignments" ADD CONSTRAINT "pair_assignments_pairId_fkey" FOREIGN KEY ("pairId") REFERENCES "round_pairs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pair_assignments" ADD CONSTRAINT "pair_assignments_firstId_fkey" FOREIGN KEY ("firstId") REFERENCES "physical_samples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pair_assignments" ADD CONSTRAINT "pair_assignments_secondId_fkey" FOREIGN KEY ("secondId") REFERENCES "physical_samples"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_responses" ADD CONSTRAINT "test_responses_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "pair_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "allocation_recommendations" ADD CONSTRAINT "allocation_recommendations_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "test_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Enforce row-level units and invariants independently of application validation.
ALTER TABLE "projects" ADD CONSTRAINT project_positive_sizes CHECK ("bottleGrams" > 0 AND "batchGrams" >= "bottleGrams" AND "budget" > 0);
ALTER TABLE "materials" ADD CONSTRAINT material_valid_units CHECK ("maxBps" BETWEEN 1 AND 10000 AND "pricePerKg" >= 0 AND "stockGrams" >= 0);
ALTER TABLE "project_materials" ADD CONSTRAINT project_material_valid_limit CHECK ("maxBps" BETWEEN 1 AND 10000);
ALTER TABLE "formula_ingredients" ADD CONSTRAINT formula_ingredient_valid_bps CHECK ("bps" BETWEEN 1 AND 10000);
ALTER TABLE "physical_samples" ADD CONSTRAINT physical_sample_blind_code CHECK ("code" ~ '^[0-9]{3}$');
ALTER TABLE "test_sessions" ADD CONSTRAINT test_session_positive_budget CHECK ("budget" > 0);
ALTER TABLE "tester_invites" ADD CONSTRAINT tester_invite_positive_limit CHECK ("limit" > 0);
ALTER TABLE "round_pairs" ADD CONSTRAINT distinct_round_samples CHECK ("sampleAId" < "sampleBId" AND "quota" > 0);
ALTER TABLE "pair_assignments" ADD CONSTRAINT distinct_assignment_samples CHECK ("firstId" <> "secondId");

CREATE FUNCTION bassniff_check_formula_total() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  formula_id text;
  total integer;
BEGIN
  formula_id := CASE WHEN TG_TABLE_NAME = 'formula_versions' THEN NEW.id WHEN TG_OP = 'DELETE' THEN OLD."formulaId" ELSE NEW."formulaId" END;
  IF EXISTS (SELECT 1 FROM "formula_versions" WHERE id = formula_id) THEN
    SELECT COALESCE(SUM(bps), 0) INTO total FROM "formula_ingredients" WHERE "formulaId" = formula_id;
    IF total <> 10000 THEN
      RAISE EXCEPTION 'Formula composition must total 10000 basis points';
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER formula_total_on_creation AFTER INSERT ON "formula_versions" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bassniff_check_formula_total();
CREATE CONSTRAINT TRIGGER formula_total_on_ingredient AFTER INSERT OR UPDATE OR DELETE ON "formula_ingredients" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bassniff_check_formula_total();
