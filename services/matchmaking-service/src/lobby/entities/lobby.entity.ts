import { Lobby, LobbyPlayer, LobbyStatus } from '@prisma/client';

export type LobbyWithPlayers = Lobby & {
  players: LobbyPlayer[];
};

export function isLobbyFull(lobby: LobbyWithPlayers): boolean {
  return lobby.players.length >= 2;
}

export function isLobbyOwner(lobby: Lobby, userId: string): boolean {
  return lobby.ownerId === userId;
}

export function isPlayerInLobby(
  lobby: LobbyWithPlayers,
  userId: string,
): boolean {
  return lobby.players.some((p) => p.playerId === userId);
}

export function canStartLobby(lobby: LobbyWithPlayers): boolean {
  return lobby.status === LobbyStatus.FULL && lobby.players.length === 2;
}

export type { Lobby, LobbyPlayer };
export { LobbyStatus };
