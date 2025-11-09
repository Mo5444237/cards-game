import { IsEnum, IsUUID, IsDateString } from 'class-validator';
import { LobbyStatus } from '@prisma/client';

export class LobbyResponseDto {
  @IsUUID()
  lobbyId: string;

  @IsEnum(LobbyStatus)
  status: LobbyStatus;

  @IsUUID()
  ownerId: string;

  @IsUUID('4', { each: true })
  players: string[];

  @IsDateString()
  createdAt: string;

  @IsDateString()
  updatedAt: string;

  constructor(partial: Partial<LobbyResponseDto>) {
    Object.assign(this, partial);
  }
}

export class LobbyStatusDto {
  @IsUUID()
  lobbyId: string;

  @IsEnum(LobbyStatus)
  status: LobbyStatus;

  @IsUUID()
  ownerId: string;

  @IsUUID('4', { each: true })
  players: string[];

  constructor(partial: Partial<LobbyStatusDto>) {
    Object.assign(this, partial);
  }
}

export class MatchStartedDto {
  @IsUUID()
  matchId: string;

  @IsEnum(['CREATED', 'SUBSET_SELECTION', 'IN_PROGRESS', 'COMPLETED'])
  status: string;

  constructor(partial: Partial<MatchStartedDto>) {
    Object.assign(this, partial);
  }
}

export class LobbyCreatedDto {
  @IsUUID()
  lobbyId: string;

  @IsEnum(LobbyStatus)
  status: LobbyStatus;

  constructor(partial: Partial<LobbyCreatedDto>) {
    Object.assign(this, partial);
  }
}

export class LobbyJoinedDto {
  @IsUUID()
  lobbyId: string;

  @IsEnum(LobbyStatus)
  status: LobbyStatus;

  @IsUUID('4', { each: true })
  players: string[];

  constructor(partial: Partial<LobbyJoinedDto>) {
    Object.assign(this, partial);
  }
}
