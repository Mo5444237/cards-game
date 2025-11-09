import { TurnOutcome } from '@prisma/client';

export class TurnStateDto {
  matchId: string;
  currentTurn: number;
  nextPlayerId: string | null;
  playerAScore: number;
  playerBScore: number;
  timeLeftSec: number;
  currentTurnState: {
    turnNumber: number;
    playerACardId: string | null;
    playerBCardId: string | null;
    outcome: TurnOutcome | null;
  };
}
