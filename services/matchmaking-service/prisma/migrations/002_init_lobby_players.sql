-- CreateTable: lobby_players (junction table)
CREATE TABLE "lobby_players" (
    "lobby_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lobby_players_pkey" PRIMARY KEY ("lobby_id","player_id")
);

-- AddForeignKey: lobby_players -> lobbies (CASCADE delete)
ALTER TABLE "lobby_players" 
    ADD CONSTRAINT "lobby_players_lobby_id_fkey" 
    FOREIGN KEY ("lobby_id") 
    REFERENCES "lobbies"("id") 
    ON DELETE CASCADE 
    ON UPDATE CASCADE;

-- CreateIndex: lobby_players_player_id_idx (for lookups by player)
CREATE INDEX "lobby_players_player_id_idx" ON "lobby_players"("player_id");
