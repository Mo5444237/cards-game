-- AlterTable
ALTER TABLE "matches" ADD COLUMN "turn_started_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "draft_pools" ADD COLUMN "turn_started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;
