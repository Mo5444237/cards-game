import {
  IsString,
  IsInt,
  IsArray,
  IsOptional,
  ValidateNested,
  IsNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';
import { TurnEventDto } from './turn-event.dto';

export class MatchSummaryDto {
  @IsString()
  @IsNotEmpty()
  matchId: string;

  @IsString()
  @IsNotEmpty()
  playerAId: string;

  @IsString()
  @IsNotEmpty()
  playerBId: string;

  @IsString()
  @IsOptional()
  winnerId: string | null;

  @IsInt()
  scoreA: number;

  @IsInt()
  scoreB: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TurnEventDto)
  turns: TurnEventDto[];
}
