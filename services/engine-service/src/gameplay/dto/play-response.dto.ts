import { TurnOutcome } from '@prisma/client';

export class PlayResponseDto {
  accepted: boolean;
  turnNumber: number;
  outcome?: TurnOutcome;
  nextPlayerId?: string;
  matchCompleted?: boolean;
  finalScores?: {
    playerAScore: number;
    playerBScore: number;
  };
}
