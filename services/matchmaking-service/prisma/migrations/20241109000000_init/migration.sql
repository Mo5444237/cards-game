-- CreateEnum
CREATE TYPE "LobbyStatus" AS ENUM ('OPEN', 'FULL', 'STARTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "lobbies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" UUID NOT NULL,
    "status" "LobbyStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lobbies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lobby_players" (
    "lobby_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lobby_players_pkey" PRIMARY KEY ("lobby_id","player_id")
);

-- CreateIndex
CREATE INDEX "lobbies_owner_id_idx" ON "lobbies"("owner_id");

-- CreateIndex
CREATE INDEX "lobbies_status_idx" ON "lobbies"("status");

-- CreateIndex
CREATE INDEX "lobbies_created_at_idx" ON "lobbies"("created_at");

-- CreateIndex
CREATE INDEX "lobby_players_player_id_idx" ON "lobby_players"("player_id");

-- AddForeignKey
ALTER TABLE "lobby_players" ADD CONSTRAINT "lobby_players_lobby_id_fkey" FOREIGN KEY ("lobby_id") REFERENCES "lobbies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
