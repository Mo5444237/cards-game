import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CardsService } from '../cards/cards.service';
import { Card } from '../cards/cards.types';
import { MatchStatus } from '@prisma/client';
import { DraftSnapshotDto, PickResponseDto } from './dto';
import {
  MatchNotFoundException,
  InvalidMatchStateException,
  NotYourTurnException,
  CardNotInPoolException,
  CardAlreadyPickedException,
  IllegalPickException,
} from '../common/exceptions/domain.exceptions';

interface PlayerPicks {
  cards: Card[];
  fireCount: number;
  waterCount: number;
  earthCount: number;
  power9PlusCount: number;
  power8PlusCount: number;
  totalPower: number;
}

@Injectable()
export class DraftService {
  private readonly logger = new Logger(DraftService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cardsService: CardsService,
  ) {}

  /**
   * Get current draft state
   */
  async getDraftSnapshot(
    matchId: string,
    traceId?: string,
  ): Promise<DraftSnapshotDto> {
    this.logger.log(`[${traceId}] Getting draft snapshot for match ${matchId}`);

    // Get match with draft pool and picks
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        draftPool: true,
        draftPicks: {
          orderBy: { pickNo: 'asc' },
        },
      },
    });

    if (!match) {
      throw new MatchNotFoundException(matchId, traceId);
    }

    if (match.status !== MatchStatus.SUBSET_SELECTION) {
      throw new InvalidMatchStateException(matchId, match.status, traceId);
    }

    if (!match.draftPool) {
      throw new Error(`Draft pool not initialized for match ${matchId}`);
    }

    // Parse pool (JSONB)
    const pool = match.draftPool.pool as unknown as Card[];

    // Get already picked cards
    const pickedCardIds = new Set(match.draftPicks.map((p) => p.cardId));

    // Filter out picked cards
    const availablePool = pool.filter((card) => !pickedCardIds.has(card.id));

    // Format picks
    const picks = match.draftPicks.map((pick) => ({
      pickNo: pick.pickNo,
      playerId: pick.playerId,
      cardId: pick.cardId,
    }));

    // Calculate real-time remaining seconds
    const turnStartedAt = match.draftPool.turnStartedAt;
    const now = new Date();
    const elapsedSeconds = Math.floor(
      (now.getTime() - turnStartedAt.getTime()) / 1000,
    );
    const timeLeftSec = Math.max(0, 45 - elapsedSeconds);

    return new DraftSnapshotDto({
      matchId: match.id,
      status: match.status,
      pool: availablePool,
      pickIndex: match.draftPool.pickIndex,
      nextPlayerId: match.draftPool.nextPlayerId,
      picks,
      timeLeftSec,
    });
  }

  /**
   * Make a draft pick
   */
  async makePick(
    matchId: string,
    userId: string,
    cardId: string,
    traceId?: string,
  ): Promise<PickResponseDto> {
    this.logger.log(
      `[${traceId}] Player ${userId} picking card ${cardId} in match ${matchId}`,
    );

    // Get match with draft data
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        draftPool: true,
        draftPicks: {
          orderBy: { pickNo: 'asc' },
        },
      },
    });

    if (!match) {
      throw new MatchNotFoundException(matchId, traceId);
    }

    if (match.status !== MatchStatus.SUBSET_SELECTION) {
      throw new InvalidMatchStateException(matchId, match.status, traceId);
    }

    if (!match.draftPool) {
      throw new Error(`Draft pool not initialized for match ${matchId}`);
    }

    // Check if it's the player's turn
    if (match.draftPool.nextPlayerId !== userId) {
      throw new NotYourTurnException(matchId, traceId);
    }

    // Check for timeout - if more than 45 seconds elapsed, handle timeout
    const turnStartedAt = match.draftPool.turnStartedAt;
    const now = new Date();
    const elapsedSeconds = Math.floor(
      (now.getTime() - turnStartedAt.getTime()) / 1000,
    );

    if (elapsedSeconds > 45) {
      // Timeout occurred - increment timeout counter and auto-pick random card
      return await this.handleTimeout(match, userId, traceId);
    }

    // Parse pool
    const pool = match.draftPool.pool as unknown as Card[];

    // Check if card is in pool
    const card = pool.find((c) => c.id === cardId);
    if (!card) {
      throw new CardNotInPoolException(cardId, traceId);
    }

    // Check if card already picked
    const alreadyPicked = match.draftPicks.some((p) => p.cardId === cardId);
    if (alreadyPicked) {
      throw new CardAlreadyPickedException(cardId, traceId);
    }

    // Get player's current picks
    const playerPicks = match.draftPicks
      .filter((p) => p.playerId === userId)
      .map((p) => p.cardId);

    // Validate pick is legal
    await this.validatePick(
      card,
      playerPicks,
      match.draftPicks,
      pool,
      match.playerAId,
      match.playerBId,
      traceId,
    );

    // Calculate next picker
    const currentPickIndex = match.draftPool.pickIndex;
    const nextPickIndex = currentPickIndex + 1;
    const nextPlayerId = this.getNextPickerId(
      nextPickIndex,
      match.playerAId,
      match.playerBId,
    );

    // Make the pick in a transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Create draft pick record
      await tx.draftPick.create({
        data: {
          matchId,
          pickNo: currentPickIndex,
          playerId: userId,
          cardId,
        },
      });

      // Update draft pool
      await tx.draftPool.update({
        where: { matchId },
        data: {
          pickIndex: nextPickIndex,
          nextPlayerId,
          timeLeftSec: 45, // Reset timer
          turnStartedAt: new Date(), // Reset timestamp for next turn
        },
      });

      return { pickNo: currentPickIndex, nextPlayerId };
    });

    // Check if draft is complete (20 picks)
    const draftComplete = currentPickIndex === 20;

    if (draftComplete) {
      await this.finalizeDraft(
        matchId,
        match.playerAId,
        match.playerBId,
        traceId,
      );
    }

    return new PickResponseDto({
      accepted: true,
      pickNo: result.pickNo,
      nextPlayerId: result.nextPlayerId,
      draftComplete,
    });
  }

  /**
   * Calculate next picker based on snake draft order
   * Pick order: A B B A A B B A A B B A A B B A A B B A
   */
  private getNextPickerId(
    pickIndex: number,
    playerAId: string,
    playerBId: string,
  ): string {
    // Snake draft pattern (picks 1-20)
    // Picks 1,4,5,8,9,12,13,16,17,20 → Player A (10 picks)
    // Picks 2,3,6,7,10,11,14,15,18,19 → Player B (10 picks)

    const snakeOrder = [
      'A',
      'B',
      'B',
      'A',
      'A',
      'B',
      'B',
      'A',
      'A',
      'B',
      'B',
      'A',
      'A',
      'B',
      'B',
      'A',
      'A',
      'B',
      'B',
      'A',
    ];

    const playerLetter = snakeOrder[pickIndex - 1];
    return playerLetter === 'A' ? playerAId : playerBId;
  }

  /**
   * Validate if a pick is legal (constraints + feasibility)
   */
  private async validatePick(
    card: Card,
    playerPickIds: string[],
    allPicks: any[],
    pool: Card[],
    playerAId: string,
    playerBId: string,
    traceId?: string,
  ): Promise<void> {
    // Get player's current cards
    const playerCards = playerPickIds
      .map((id) => pool.find((c) => c.id === id))
      .filter((c) => c !== undefined) as Card[];

    // Calculate stats after adding this card
    const newCards = [...playerCards, card];
    const stats = this.calculatePlayerStats(newCards);

    // Check immediate constraints
    // Max 2 cards with power >= 9
    if (stats.power9PlusCount > 2) {
      throw new IllegalPickException(
        'Cannot have more than 2 cards with power >= 9',
        traceId,
      );
    }

    // Max 4 cards with power >= 8
    if (stats.power8PlusCount > 4) {
      throw new IllegalPickException(
        'Cannot have more than 4 cards with power >= 8',
        traceId,
      );
    }

    // Max total power 65
    if (stats.totalPower > 65) {
      throw new IllegalPickException('Total power cannot exceed 65', traceId);
    }

    // If not at 10 cards yet, check feasibility
    if (newCards.length < 10) {
      const remainingPool = this.getRemainingPool(pool, allPicks);
      const canComplete = this.checkFeasibility(newCards, remainingPool);

      if (!canComplete) {
        throw new IllegalPickException(
          'This pick would make it impossible to complete a legal deck',
          traceId,
        );
      }
    }

    // If at 10 cards, verify all constraints
    if (newCards.length === 10) {
      if (stats.fireCount < 2 || stats.waterCount < 2 || stats.earthCount < 2) {
        throw new IllegalPickException(
          'Must have at least 2 cards of each element',
          traceId,
        );
      }
    }
  }

  /**
   * Check if remaining pool allows completing a legal deck
   */
  private checkFeasibility(
    currentCards: Card[],
    remainingPool: Card[],
  ): boolean {
    const needed = 10 - currentCards.length;
    const stats = this.calculatePlayerStats(currentCards);

    // Need to pick 'needed' more cards from remainingPool
    // Check if we can satisfy all constraints

    // Greedy check: Can we pick enough to meet element minimums?
    const fireNeeded = Math.max(0, 2 - stats.fireCount);
    const waterNeeded = Math.max(0, 2 - stats.waterCount);
    const earthNeeded = Math.max(0, 2 - stats.earthCount);

    const fireAvailable = remainingPool.filter(
      (c) => c.element === 'FIRE',
    ).length;
    const waterAvailable = remainingPool.filter(
      (c) => c.element === 'WATER',
    ).length;
    const earthAvailable = remainingPool.filter(
      (c) => c.element === 'EARTH',
    ).length;

    if (
      fireNeeded > fireAvailable ||
      waterNeeded > waterAvailable ||
      earthNeeded > earthAvailable
    ) {
      return false;
    }

    // Simple feasibility: Check if we can pick lowest power cards and stay under 65
    const sortedByPower = [...remainingPool].sort((a, b) => a.power - b.power);
    const lowestCards = sortedByPower.slice(0, needed);
    const additionalPower = lowestCards.reduce((sum, c) => sum + c.power, 0);

    if (stats.totalPower + additionalPower > 65) {
      return false;
    }

    // Check power9Plus constraint
    const power9InRemaining = remainingPool.filter((c) => c.power >= 9).length;
    const power9Needed = Math.max(0, 2 - stats.power9PlusCount);
    if (power9Needed > power9InRemaining + needed) {
      // This is actually fine - we don't NEED power 9 cards
    }

    return true;
  }

  /**
   * Get remaining pool for a specific player
   */
  private getRemainingPool(pool: Card[], allPicks: any[]): Card[] {
    const pickedCardIds = new Set(allPicks.map((p) => p.cardId));
    return pool.filter((card) => !pickedCardIds.has(card.id));
  }

  /**
   * Calculate player stats from cards
   */
  private calculatePlayerStats(cards: Card[]): PlayerPicks {
    const fireCount = cards.filter((c) => c.element === 'FIRE').length;
    const waterCount = cards.filter((c) => c.element === 'WATER').length;
    const earthCount = cards.filter((c) => c.element === 'EARTH').length;
    const power9PlusCount = cards.filter((c) => c.power >= 9).length;
    const power8PlusCount = cards.filter((c) => c.power >= 8).length;
    const totalPower = cards.reduce((sum, c) => sum + c.power, 0);

    return {
      cards,
      fireCount,
      waterCount,
      earthCount,
      power9PlusCount,
      power8PlusCount,
      totalPower,
    };
  }

  /**
   * Finalize draft - create selected_decks and transition to IN_PROGRESS
   */
  private async finalizeDraft(
    matchId: string,
    playerAId: string,
    playerBId: string,
    traceId?: string,
  ): Promise<void> {
    this.logger.log(`[${traceId}] Finalizing draft for match ${matchId}`);

    const picks = await this.prisma.draftPick.findMany({
      where: { matchId },
      orderBy: { pickNo: 'asc' },
    });

    // Separate picks by player
    const playerAPicks = picks.filter((p) => p.playerId === playerAId);
    const playerBPicks = picks.filter((p) => p.playerId === playerBId);

    // Create selected_decks entries
    await this.prisma.$transaction(async (tx) => {
      // Player A's deck
      await tx.selectedDeck.create({
        data: {
          matchId,
          playerId: playerAId,
          cards: playerAPicks.map((p) => p.cardId),
        },
      });

      // Player B's deck
      await tx.selectedDeck.create({
        data: {
          matchId,
          playerId: playerBId,
          cards: playerBPicks.map((p) => p.cardId),
        },
      });

      // Update match status and set first player for gameplay
      await tx.match.update({
        where: { id: matchId },
        data: {
          status: MatchStatus.IN_PROGRESS,
          nextPlayerId: playerAId, // Player A goes first in gameplay
          turnStartedAt: new Date(), // Start timer for first gameplay turn
        },
      });
    });

    this.logger.log(
      `[${traceId}] Draft finalized, match ${matchId} now IN_PROGRESS`,
    );
  }

  /**
   * Handle timeout - auto-pick random valid card
   */
  private async handleTimeout(
    match: any,
    userId: string,
    traceId?: string,
  ): Promise<PickResponseDto> {
    this.logger.warn(
      `[${traceId}] Timeout for player ${userId} in match ${match.id}`,
    );

    const isPlayerA = match.playerAId === userId;
    const timeoutField = isPlayerA ? 'timeoutsA' : 'timeoutsB';
    const currentTimeouts = match.draftPool[timeoutField];

    // If this is the second timeout, forfeit the match
    if (currentTimeouts >= 1) {
      await this.forfeitMatch(match.id, userId, traceId);
      throw new IllegalPickException(
        'Match forfeited due to 2 timeouts',
        traceId,
      );
    }

    // Auto-pick a random valid card
    const pool = match.draftPool.pool as unknown as Card[];
    const pickedCardIds = new Set(match.draftPicks.map((p) => p.cardId));
    const availableCards = pool.filter((card) => !pickedCardIds.has(card.id));

    // Get player's current picks for validation
    const playerPicks = match.draftPicks
      .filter((p) => p.playerId === userId)
      .map((p) => p.cardId);

    // Find a valid card (try all available cards)
    let validCard: Card | null = null;
    for (const card of availableCards) {
      try {
        await this.validatePick(
          card,
          playerPicks,
          match.draftPicks,
          pool,
          match.playerAId,
          match.playerBId,
          traceId,
        );
        validCard = card;
        break;
      } catch (error) {
        // Try next card
        continue;
      }
    }

    // If no valid card found, pick the first available (should never happen)
    if (!validCard && availableCards.length > 0) {
      validCard = availableCards[0];
    }

    if (!validCard) {
      throw new Error('No valid cards available for auto-pick');
    }

    // Execute the auto-pick
    const currentPickIndex = match.draftPool.pickIndex;
    const nextPickIndex = currentPickIndex + 1;
    const nextPlayerId = this.getNextPickerId(
      nextPickIndex,
      match.playerAId,
      match.playerBId,
    );

    const result = await this.prisma.$transaction(async (tx) => {
      // Create draft pick record
      await tx.draftPick.create({
        data: {
          matchId: match.id,
          pickNo: currentPickIndex,
          playerId: userId,
          cardId: validCard.id,
        },
      });

      // Update draft pool with timeout increment
      await tx.draftPool.update({
        where: { matchId: match.id },
        data: {
          pickIndex: nextPickIndex,
          nextPlayerId,
          timeLeftSec: 45,
          turnStartedAt: new Date(),
          [timeoutField]: currentTimeouts + 1,
        },
      });

      return { pickNo: currentPickIndex, nextPlayerId };
    });

    // Check if draft is complete
    const draftComplete = currentPickIndex === 20;
    if (draftComplete) {
      await this.finalizeDraft(
        match.id,
        match.playerAId,
        match.playerBId,
        traceId,
      );
    }

    this.logger.warn(
      `[${traceId}] Auto-picked card ${validCard.id} for player ${userId} (timeout)`,
    );

    return new PickResponseDto({
      accepted: true,
      pickNo: result.pickNo,
      nextPlayerId: result.nextPlayerId,
      draftComplete,
    });
  }

  /**
   * Forfeit match due to excessive timeouts
   */
  private async forfeitMatch(
    matchId: string,
    playerId: string,
    traceId?: string,
  ): Promise<void> {
    this.logger.warn(
      `[${traceId}] Forfeiting match ${matchId} for player ${playerId}`,
    );

    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) return;

    const winnerId =
      match.playerAId === playerId ? match.playerBId : match.playerAId;

    await this.prisma.match.update({
      where: { id: matchId },
      data: {
        status: MatchStatus.FORFEITED,
        winnerId,
      },
    });
  }
}
