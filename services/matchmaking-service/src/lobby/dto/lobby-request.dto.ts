import { IsUUID } from 'class-validator';

export class CreateLobbyDto {
  // Empty - all data comes from JWT and is auto-generated
  // Kept for future extensibility (e.g., lobby settings)
}

export class JoinLobbyDto {
  // Empty - lobbyId comes from route params, playerId from JWT
}

export class LeaveLobbyDto {
  // Empty - lobbyId from params, playerId from JWT
}

export class StartMatchDto {
  // Empty - all validation done via guards and service logic
}

export class LobbyParamsDto {
  @IsUUID('4')
  id: string;
}
