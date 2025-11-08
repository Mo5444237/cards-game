-- CreateEnum: Lobby status states
CREATE TYPE "LobbyStatus" AS ENUM ('OPEN', 'FULL', 'STARTED', 'CANCELLED');

-- CreateTable: lobbies
CREATE TABLE "lobbies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" UUID NOT NULL,
    "status" "LobbyStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lobbies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: lobbies_owner_id_idx
CREATE INDEX "lobbies_owner_id_idx" ON "lobbies"("owner_id");

-- CreateIndex: lobbies_status_idx
CREATE INDEX "lobbies_status_idx" ON "lobbies"("status");

-- CreateIndex: lobbies_created_at_idx
CREATE INDEX "lobbies_created_at_idx" ON "lobbies"("created_at");
