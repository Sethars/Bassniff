CREATE TYPE "InstagramCaptionStatus" AS ENUM ('EMPTY', 'RUNNING', 'READY', 'ERROR');

ALTER TABLE "instagram_drafts"
  ADD COLUMN "captionStatus" "InstagramCaptionStatus" NOT NULL DEFAULT 'READY',
  ADD COLUMN "captionError" TEXT,
  ADD COLUMN "captionJob" TEXT,
  ADD COLUMN "captionStartedAt" TIMESTAMP(3),
  ADD COLUMN "captionRevision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "imageErrorCode" TEXT,
  ADD COLUMN "imageProvider" TEXT,
  ADD COLUMN "referenceOriginal" BYTEA,
  ADD COLUMN "referenceMimeType" TEXT;

UPDATE "instagram_drafts" SET "captionStatus" = 'EMPTY' WHERE trim(caption) = '';
ALTER TABLE "instagram_oauth_states" ADD COLUMN "sessionHash" TEXT;
