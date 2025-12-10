import { IsString, IsBoolean, IsOptional } from 'class-validator';

export class MatchResultDto {
  @IsString()
  matchId: string;

  @IsOptional()
  @IsString()
  winnerId: string | null;

  @IsOptional()
  @IsString()
  loserId: string | null;

  @IsBoolean()
  draw: boolean;
}
