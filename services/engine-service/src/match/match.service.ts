import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CardsService } from '../cards/cards.service';
import { HistoryClientService } from '../history/history-client.service';
import { LeaderboardClientService } from '../leaderboard/leaderboard-client.service';
import { MatchStatus } from '@prisma/client';
import {
  MatchCreatedDto,
  MatchStartedDto,
  MatchStateDto,
  CreateMatchDto,
  SurrenderResponseDto,
} from './dto';
import {
  MatchNotFoundException,
  NotMatchParticipantException,
  InvalidMatchStateException,
} from '../common/exceptions/domain.exceptions';

@Injectable()
export class MatchService {
  private readonly logger = new Logger(MatchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cardsService: CardsService,
    private readonly historyClient: HistoryClientService,
    private readonly leaderboardClient: LeaderboardClientService,
  ) {}

  /**
   * Create a new match (called by Matchmaking Service)
   * - Creates match record with CREATED status
   * - Initializes 10 empty turns
   */
  async createMatch(
    createDto: CreateMatchDto,
    traceId?: string,
  ): Promise<MatchCreatedDto> {
    const { playerAId, playerBId } = createDto;

    this.logger.log(
      `[${traceId}] Creating match between ${playerAId} and ${playerBId}`,
    );

    // Create match with turns in a transaction
    const match = await this.prisma.$transaction(async (tx) => {
      // Create match
      const newMatch = await tx.match.create({
        data: {
          playerAId,
          playerBId,
          status: MatchStatus.CREATED,
          scoreA: 0,
          scoreB: 0,
          currentTurn: 1,
        },
      });

      // Create 10 empty turns
      const turnsData = Array.from({ length: 10 }, (_, i) => ({
        matchId: newMatch.id,
        turnNo: i + 1,
      }));

      await tx.turn.createMany({
        data: turnsData,
      });

      return newMatch;
    });

    this.logger.log(`[${traceId}] Match created: ${match.id}`);

    return new MatchCreatedDto({
      matchId: match.id,
      status: match.status,
    });
  }

  /**
   * Start a match - transition to SUBSET_SELECTION (Internal - no auth)
   * - Called by Matchmaking Service
   * - Generates draft pool (24 cards: 8 per element)
   * - Initializes draft_pools record
   * - Sets next picker to Player A
   */
  async startMatchInternal(
    matchId: string,
    traceId?: string,
  ): Promise<MatchStartedDto> {
    this.logger.log(`[${traceId}] Starting match: ${matchId}`);

    // Get match
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      throw new MatchNotFoundException(matchId, traceId);
    }

    // Check if already started
    if (match.status !== MatchStatus.CREATED) {
      // Idempotent - if already in SUBSET_SELECTION, return current state
      if (match.status === MatchStatus.SUBSET_SELECTION) {
        this.logger.log(
          `[${traceId}] Match ${matchId} already in SUBSET_SELECTION`,
        );
        return new MatchStartedDto({
          matchId: match.id,
          status: match.status,
          currentTurn: match.currentTurn,
        });
      }

      throw new InvalidMatchStateException(matchId, match.status, traceId);
    }

    // Generate draft pool
    const draftPool = this.cardsService.generateDraftPool();

    // Update match and create draft pool
    const updatedMatch = await this.prisma.$transaction(async (tx) => {
      // Update match status
      const updated = await tx.match.update({
        where: { id: matchId },
        data: {
          status: MatchStatus.SUBSET_SELECTION,
        },
      });

      // Create draft pool
      await tx.draftPool.create({
        data: {
          matchId,
          pool: draftPool as any, // JSONB field - Prisma typing issue
          pickIndex: 1,
          nextPlayerId: match.playerAId, // Player A picks first
          timeLeftSec: 45,
          timeoutsA: 0,
          timeoutsB: 0,
          turnStartedAt: new Date(), // Start timer for first pick
        },
      });

      return updated;
    });

    this.logger.log(
      `[${traceId}] Match ${matchId} started with ${draftPool.length} cards in pool`,
    );

    return new MatchStartedDto({
      matchId: updatedMatch.id,
      status: updatedMatch.status,
      currentTurn: updatedMatch.currentTurn,
    });
  }

  /**
   * Get current match state for a player
   */
  async getMatchState(
    matchId: string,
    userId: string,
    traceId?: string,
  ): Promise<MatchStateDto> {
    this.logger.log(
      `[${traceId}] Getting match state: ${matchId} for ${userId}`,
    );

    // Get match with turns
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        turns: {
          orderBy: { turnNo: 'asc' },
        },
      },
    });

    if (!match) {
      throw new MatchNotFoundException(matchId, traceId);
    }

    // Check if user is a participant
    const isPlayerA = match.playerAId === userId;
    const isPlayerB = match.playerBId === userId;

    if (!isPlayerA && !isPlayerB) {
      throw new NotMatchParticipantException(matchId, userId, traceId);
    }

    // Determine which player the user is
    const you = isPlayerA ? 'A' : 'B';

    // Extract used cards from turns
    const usedCardsA: string[] = [];
    const usedCardsB: string[] = [];

    for (const turn of match.turns) {
      if (turn.cardA) usedCardsA.push(turn.cardA);
      if (turn.cardB) usedCardsB.push(turn.cardB);
    }

    return new MatchStateDto({
      matchId: match.id,
      status: match.status,
      you,
      currentTurn: match.currentTurn,
      score: {
        A: match.scoreA,
        B: match.scoreB,
      },
      used: {
        A: usedCardsA,
        B: usedCardsB,
      },
      winnerId: match.winnerId,
    });
  }

  /**
   * Helper: Check if user is participant in match
   */
  async isMatchParticipant(matchId: string, userId: string): Promise<boolean> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { playerAId: true, playerBId: true },
    });

    if (!match) return false;

    return match.playerAId === userId || match.playerBId === userId;
  }

  /**
   * Helper: Get match by ID (throws if not found)
   */
  async getMatchById(matchId: string, traceId?: string) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      throw new MatchNotFoundException(matchId, traceId);
    }

    return match;
  }

  /**
   * Surrender match - player forfeits, opponent wins
   */
  async surrenderMatch(
    matchId: string,
    userId: string,
    traceId?: string,
  ): Promise<SurrenderResponseDto> {
    this.logger.log(
      `[${traceId}] Player ${userId} surrendering match ${matchId}`,
    );

    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      throw new MatchNotFoundException(matchId, traceId);
    }

    // Verify user is a participant
    if (match.playerAId !== userId && match.playerBId !== userId) {
      throw new NotMatchParticipantException(matchId, userId, traceId);
    }

    // Check if match can be surrendered (not already finished)
    if (
      match.status === MatchStatus.COMPLETED ||
      match.status === MatchStatus.FORFEITED ||
      match.status === MatchStatus.CANCELLED
    ) {
      throw new InvalidMatchStateException(matchId, match.status, traceId);
    }

    // Determine winner (the opponent)
    const winnerId =
      match.playerAId === userId ? match.playerBId : match.playerAId;
    const loserId = userId;

    // Update match status to COMPLETED with winner
    const updatedMatch = await this.prisma.match.update({
      where: { id: matchId },
      data: {
        status: MatchStatus.COMPLETED,
        winnerId,
      },
    });

    this.logger.log(
      `[${traceId}] Match ${matchId} surrendered by ${userId}, winner: ${winnerId}`,
    );

    // Emit match result to Leaderboard service
    await this.emitMatchResult(
      matchId,
      match.playerAId,
      match.playerBId,
      winnerId,
      loserId,
      traceId,
    );

    // Emit match summary to History service
    await this.emitMatchSummary(
      matchId,
      match.playerAId,
      match.playerBId,
      winnerId,
      match.scoreA,
      match.scoreB,
    );

    return new SurrenderResponseDto({
      matchId: updatedMatch.id,
      status: updatedMatch.status,
      winnerId,
      message: 'Match forfeited. Opponent wins.',
    });
  }

  /**
   * Emit match result to Leaderboard service
   */
  private async emitMatchResult(
    matchId: string,
    playerAId: string,
    playerBId: string,
    winnerId: string,
    loserId: string,
    traceId: string,
  ): Promise<void> {
    try {
      await this.leaderboardClient.emitMatchResult(
        {
          matchId,
          winnerId,
          loserId,
          draw: false, // Surrender is never a draw
        },
        traceId,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(
        `Failed to emit match result for match ${matchId}: ${errorMessage}`,
      );
    }
  }

  /**
   * Emit match summary to History service
   */
  private async emitMatchSummary(
    matchId: string,
    playerAId: string,
    playerBId: string,
    winnerId: string,
    scoreA: number,
    scoreB: number,
  ): Promise<void> {
    try {
      const allTurns = await this.prisma.turn.findMany({
        where: {
          matchId,
          outcome: { not: null }, // Only include resolved turns
        },
        orderBy: { turnNo: 'asc' },
      });

      const turns = allTurns.map((turn) => ({
        matchId: turn.matchId,
        playerAId,
        playerBId,
        turnNo: turn.turnNo,
        playerACard: turn.cardA || '',
        playerBCard: turn.cardB || '',
        outcome: turn.outcome as 'A_WINS' | 'B_WINS' | 'DRAW',
      }));

      // Generate unique idempotency key for match summary
      const summaryIdempotencyKey = `${matchId}-surrender-summary`;
      await this.historyClient.emitMatchSummary(
        {
          matchId,
          playerAId,
          playerBId,
          winnerId,
          scoreA,
          scoreB,
          turns,
        },
        summaryIdempotencyKey,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(
        `Failed to emit match summary for match ${matchId}: ${errorMessage}`,
      );
    }
  }
}
