import {
  IsString,
  IsInt,
  IsEnum,
  IsNotEmpty,
  IsOptional,
} from 'class-validator';
import { TurnOutcome } from '../enums';

export class TurnEventDto {
  @IsString()
  @IsNotEmpty()
  matchId: string;

  @IsString()
  @IsNotEmpty()
  playerAId: string;

  @IsString()
  @IsNotEmpty()
  playerBId: string;

  @IsInt()
  turnNo: number;

  @IsString()
  @IsOptional()
  playerACard: string;

  @IsString()
  @IsOptional()
  playerBCard: string;

  @IsEnum(TurnOutcome)
  outcome: TurnOutcome;
}
