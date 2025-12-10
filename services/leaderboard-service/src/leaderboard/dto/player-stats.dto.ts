import { IsString, IsInt, IsOptional } from 'class-validator';

export class PlayerStatsDto {
  @IsString()
  playerId: string;

  @IsInt()
  matchesPlayed: number;

  @IsInt()
  wins: number;

  @IsInt()
  losses: number;

  @IsInt()
  draws: number;

  @IsInt()
  score: number;

  @IsOptional()
  @IsInt()
  rank?: number;
}
