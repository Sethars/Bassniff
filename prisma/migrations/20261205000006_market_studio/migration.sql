-- CreateEnum
CREATE TYPE "MarketMode" AS ENUM ('LIVE', 'DEMO');

-- CreateEnum
CREATE TYPE "MarketSource" AS ENUM ('GNEWS', 'YOUTUBE', 'TIKTOK');

-- CreateEnum
CREATE TYPE "RefreshStatus" AS ENUM ('RUNNING', 'READY', 'EMPTY', 'ERROR', 'QUOTA', 'UNCONFIGURED');

-- CreateEnum
CREATE TYPE "InstagramMode" AS ENUM ('LIVE', 'DEMO');

-- CreateEnum
CREATE TYPE "InstagramImageStatus" AS ENUM ('EMPTY', 'RUNNING', 'READY', 'ERROR');

-- CreateEnum
CREATE TYPE "InstagramPublishStatus" AS ENUM ('CREATING', 'SENDING', 'UNKNOWN', 'FAILED', 'PUBLISHED');

-- CreateTable
CREATE TABLE "market_refresh" (
    "mode" "MarketMode" NOT NULL,
    "source" "MarketSource" NOT NULL,
    "status" "RefreshStatus" NOT NULL DEFAULT 'UNCONFIGURED',
    "lease" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "lastAttempt" TIMESTAMP(3),
    "lastSuccess" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "detail" TEXT,

    CONSTRAINT "market_refresh_pkey" PRIMARY KEY ("mode","source")
);

-- CreateTable
CREATE TABLE "market_observations" (
    "id" TEXT NOT NULL,
    "mode" "MarketMode" NOT NULL,
    "source" "MarketSource" NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "metrics" JSONB,

    CONSTRAINT "market_observations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_references" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "notes" TEXT[],
    "price" DECIMAL(14,2),
    "currency" TEXT NOT NULL,
    "volumeMl" DECIMAL(9,2),
    "channel" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL,
    "notesVerified" BOOLEAN NOT NULL DEFAULT false,
    "selected" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "market_references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_positions" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "findings" JSONB NOT NULL,
    "ideas" JSONB NOT NULL,
    "gaps" TEXT[],
    "evidence" JSONB NOT NULL,
    "method" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instagram_accounts" (
    "workspaceId" TEXT NOT NULL,
    "mode" "InstagramMode" NOT NULL,
    "accountId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "tokenCipher" TEXT,
    "expiresAt" TIMESTAMP(3),
    "scopes" TEXT[],

    CONSTRAINT "instagram_accounts_pkey" PRIMARY KEY ("workspaceId","mode")
);

-- CreateTable
CREATE TABLE "instagram_oauth_states" (
    "hash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "projectId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instagram_oauth_states_pkey" PRIMARY KEY ("hash")
);

-- CreateTable
CREATE TABLE "instagram_drafts" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "formulaId" TEXT,
    "mode" "InstagramMode" NOT NULL,
    "brief" JSONB NOT NULL,
    "context" JSONB NOT NULL,
    "positioning" JSONB,
    "caption" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "imageStatus" "InstagramImageStatus" NOT NULL DEFAULT 'EMPTY',
    "imageError" TEXT,
    "imageJob" TEXT,
    "imageStartedAt" TIMESTAMP(3),
    "imageRevision" TEXT,
    "imageKind" TEXT,
    "visual" BYTEA,
    "referencePhoto" BYTEA,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instagram_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instagram_publications" (
    "id" TEXT NOT NULL,
    "draftId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "revision" TEXT NOT NULL,
    "status" "InstagramPublishStatus" NOT NULL,
    "containerId" TEXT,
    "postId" TEXT,
    "permalink" TEXT,
    "error" TEXT,
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instagram_publications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "market_observations_mode_source_publishedAt_idx" ON "market_observations"("mode", "source", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "market_observations_mode_source_externalId_key" ON "market_observations"("mode", "source", "externalId");

-- CreateIndex
CREATE INDEX "market_references_projectId_idx" ON "market_references"("projectId");

-- CreateIndex
CREATE INDEX "market_positions_projectId_createdAt_idx" ON "market_positions"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "instagram_oauth_states_expiresAt_idx" ON "instagram_oauth_states"("expiresAt");

-- CreateIndex
CREATE INDEX "instagram_drafts_projectId_updatedAt_idx" ON "instagram_drafts"("projectId", "updatedAt");

-- CreateIndex
CREATE INDEX "instagram_publications_draftId_createdAt_idx" ON "instagram_publications"("draftId", "createdAt");

-- AddForeignKey
ALTER TABLE "market_references" ADD CONSTRAINT "market_references_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_positions" ADD CONSTRAINT "market_positions_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instagram_accounts" ADD CONSTRAINT "instagram_accounts_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instagram_oauth_states" ADD CONSTRAINT "instagram_oauth_states_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instagram_drafts" ADD CONSTRAINT "instagram_drafts_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instagram_drafts" ADD CONSTRAINT "instagram_drafts_formulaId_fkey" FOREIGN KEY ("formulaId") REFERENCES "formula_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instagram_publications" ADD CONSTRAINT "instagram_publications_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "instagram_drafts"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A draft can have many failed attempts, and only one active or published attempt.
CREATE UNIQUE INDEX "instagram_publications_one_active"
ON "instagram_publications" ("draftId")
WHERE status <> 'FAILED';
