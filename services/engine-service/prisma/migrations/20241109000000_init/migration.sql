-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('CREATED', 'SUBSET_SELECTION', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'FORFEITED');

-- CreateEnum
CREATE TYPE "TurnOutcome" AS ENUM ('PLAYER_A_WIN', 'PLAYER_B_WIN', 'TIE');

-- CreateTable
CREATE TABLE "matches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "player_a_id" UUID NOT NULL,
    "player_b_id" UUID NOT NULL,
    "status" "MatchStatus" NOT NULL DEFAULT 'CREATED',
    "score_a" INTEGER NOT NULL DEFAULT 0,
    "score_b" INTEGER NOT NULL DEFAULT 0,
    "current_turn" INTEGER NOT NULL DEFAULT 1,
    "next_player_id" UUID,
    "winner_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "draft_pools" (
    "match_id" UUID NOT NULL,
    "pool" JSONB NOT NULL,
    "pick_index" INTEGER NOT NULL DEFAULT 1,
    "next_player_id" UUID NOT NULL,
    "time_left_sec" INTEGER NOT NULL DEFAULT 45,
    "timeouts_a" INTEGER NOT NULL DEFAULT 0,
    "timeouts_b" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "draft_pools_pkey" PRIMARY KEY ("match_id")
);

-- CreateTable
CREATE TABLE "draft_picks" (
    "match_id" UUID NOT NULL,
    "pick_no" INTEGER NOT NULL,
    "player_id" UUID NOT NULL,
    "card_id" TEXT NOT NULL,
    "picked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "draft_picks_pkey" PRIMARY KEY ("match_id","pick_no")
);

-- CreateTable
CREATE TABLE "selected_decks" (
    "match_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "cards" TEXT[],

    CONSTRAINT "selected_decks_pkey" PRIMARY KEY ("match_id","player_id")
);

-- CreateTable
CREATE TABLE "turns" (
    "match_id" UUID NOT NULL,
    "turn_no" INTEGER NOT NULL,
    "card_a" TEXT,
    "card_b" TEXT,
    "outcome" "TurnOutcome",
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "turns_pkey" PRIMARY KEY ("match_id","turn_no")
);

-- CreateIndex
CREATE INDEX "matches_player_a_id_idx" ON "matches"("player_a_id");

-- CreateIndex
CREATE INDEX "matches_player_b_id_idx" ON "matches"("player_b_id");

-- CreateIndex
CREATE INDEX "matches_status_idx" ON "matches"("status");

-- CreateIndex
CREATE INDEX "selected_decks_match_id_idx" ON "selected_decks"("match_id");

-- CreateIndex
CREATE INDEX "turns_match_id_idx" ON "turns"("match_id");

-- CreateIndex
CREATE INDEX "turns_match_id_turn_no_idx" ON "turns"("match_id", "turn_no");

-- AddForeignKey
ALTER TABLE "draft_pools" ADD CONSTRAINT "draft_pools_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "draft_picks" ADD CONSTRAINT "draft_picks_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "selected_decks" ADD CONSTRAINT "selected_decks_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "turns" ADD CONSTRAINT "turns_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
