import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { HistoryClientService } from '../history/history-client.service';
import { LeaderboardClientService } from '../leaderboard/leaderboard-client.service';
import { CardsService } from '../cards/cards.service';
import { MatchStatus, TurnOutcome } from '@prisma/client';
import {
  MatchNotFoundException,
  InvalidMatchStateException,
  NotYourTurnException,
  CardNotInDeckException,
  CardAlreadyPlayedException,
} from '../common/exceptions/domain.exceptions';
import { TurnStateDto, PlayResponseDto } from './dto';

interface Card {
  id: string;
  element: 'FIRE' | 'WATER' | 'EARTH';
  power: number;
}

@Injectable()
export class GameplayService {
  private readonly logger = new Logger(GameplayService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly historyClient: HistoryClientService,
    private readonly leaderboardClient: LeaderboardClientService,
    private readonly cardsService: CardsService,
  ) {}

  /**
   * Get current gameplay state for a match
   */
  async getTurnState(matchId: string): Promise<TurnStateDto> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        turns: {
          where: { turnNo: { lte: 10 } },
          orderBy: { turnNo: 'asc' },
        },
        draftPool: true,
      },
    });

    if (!match) {
      throw new MatchNotFoundException(matchId);
    }

    if (match.status !== MatchStatus.IN_PROGRESS) {
      throw new InvalidMatchStateException(
        matchId,
        match.status,
        'Match is not in gameplay phase',
      );
    }

    const currentTurnData = match.turns.find(
      (t) => t.turnNo === match.currentTurn,
    );

    // Calculate real-time remaining seconds for gameplay turns
    let timeLeftSec = 45;
    if (match.turnStartedAt) {
      const now = new Date();
      const elapsedSeconds = Math.floor(
        (now.getTime() - match.turnStartedAt.getTime()) / 1000,
      );
      timeLeftSec = Math.max(0, 45 - elapsedSeconds);
    }

    return {
      matchId: match.id,
      currentTurn: match.currentTurn,
      nextPlayerId: match.nextPlayerId,
      playerAScore: match.scoreA,
      playerBScore: match.scoreB,
      timeLeftSec,
      currentTurnState: {
        turnNumber: match.currentTurn,
        playerACardId: currentTurnData?.cardA || null,
        playerBCardId: currentTurnData?.cardB || null,
        outcome: currentTurnData?.outcome || null,
      },
    };
  }

  /**
   * Play a card for the current turn
   */
  async playCard(
    matchId: string,
    playerId: string,
    cardId: string,
    traceId: string,
  ): Promise<PlayResponseDto> {
    // eslint-disable-next-line sonarjs/cognitive-complexity
    return await this.prisma.$transaction(async (tx) => {
      // 1. Fetch match with turns and selected decks
      const match = await tx.match.findUnique({
        where: { id: matchId },
        include: {
          turns: {
            where: { turnNo: { lte: 10 } },
            orderBy: { turnNo: 'asc' },
          },
          selectedDecks: true,
        },
      });

      if (!match) {
        throw new MatchNotFoundException(matchId);
      }

      if (match.status !== MatchStatus.IN_PROGRESS) {
        throw new InvalidMatchStateException(
          matchId,
          match.status,
          'Match is not in gameplay phase',
        );
      }

      // 2. Verify it's the player's turn
      if (match.nextPlayerId !== playerId) {
        throw new NotYourTurnException(matchId);
      }

      // 2.1. Check for timeout - if more than 45 seconds elapsed
      if (match.turnStartedAt) {
        const now = new Date();
        const elapsedSeconds = Math.floor(
          (now.getTime() - match.turnStartedAt.getTime()) / 1000,
        );

        if (elapsedSeconds > 45) {
          // Timeout - auto-play a random card for this player
          const randomCard = await this.handleGameplayTimeout(
            tx,
            match,
            playerId,
            traceId,
          );
          cardId = randomCard;
          this.logger.warn(
            `[${traceId}] Player ${playerId} timed out, auto-playing ${cardId}`,
          );
        }
      }

      // 3. Determine if player is A or B
      const isPlayerA = playerId === match.playerAId;
      const playerDeck = match.selectedDecks.find(
        (d) => d.playerId === playerId,
      );

      if (!playerDeck) {
        throw new CardNotInDeckException(cardId);
      }

      // 4. Validate card is in player's deck
      const deckCards = playerDeck.cards as string[];
      if (!deckCards.includes(cardId)) {
        throw new CardNotInDeckException(cardId);
      }

      // 5. Check card hasn't been played yet
      const alreadyPlayed = match.turns.some(
        (t) =>
          (isPlayerA && t.cardA === cardId) ||
          (!isPlayerA && t.cardB === cardId),
      );

      if (alreadyPlayed) {
        throw new CardAlreadyPlayedException(matchId, cardId);
      }

      // 6. Get current turn
      const currentTurn = match.turns.find(
        (t) => t.turnNo === match.currentTurn,
      );
      if (!currentTurn) {
        throw new Error(`Turn ${match.currentTurn} not found`);
      }

      // 7. Update turn with player's card
      const updatedTurnData = isPlayerA ? { cardA: cardId } : { cardB: cardId };

      await tx.turn.update({
        where: { matchId_turnNo: { matchId, turnNo: currentTurn.turnNo } },
        data: updatedTurnData,
      });

      // 8. Check if both players have played
      const bothPlayed = isPlayerA
        ? currentTurn.cardB !== null
        : currentTurn.cardA !== null;

      if (bothPlayed) {
        // Resolve the turn
        const playerACardId = isPlayerA ? cardId : currentTurn.cardA!;
        const playerBCardId = isPlayerA ? currentTurn.cardB! : cardId;

        const outcome = await this.resolveTurn(playerACardId, playerBCardId);

        // Update turn with outcome
        await tx.turn.update({
          where: { matchId_turnNo: { matchId, turnNo: currentTurn.turnNo } },
          data: { outcome, resolvedAt: new Date() },
        });

        // Update scores
        let newPlayerAScore = match.scoreA;
        let newPlayerBScore = match.scoreB;

        if (outcome === TurnOutcome.A_WINS) {
          newPlayerAScore += 1;
        } else if (outcome === TurnOutcome.B_WINS) {
          newPlayerBScore += 1;
        }
        // DRAW doesn't change scores

        // Emit turn event to History service
        await this.emitTurnEvent(
          matchId,
          match.playerAId,
          match.playerBId,
          match.currentTurn,
          playerACardId,
          playerBCardId,
          outcome,
          traceId,
        );

        // Check if match is complete (10 turns played)
        if (match.currentTurn === 10) {
          // Determine winner
          const isDraw = newPlayerAScore === newPlayerBScore;
          const winnerId = isDraw
            ? null
            : newPlayerAScore > newPlayerBScore
              ? match.playerAId
              : match.playerBId;

          // Finalize match
          await tx.match.update({
            where: { id: matchId },
            data: {
              status: MatchStatus.COMPLETED,
              scoreA: newPlayerAScore,
              scoreB: newPlayerBScore,
              winnerId,
              nextPlayerId: null,
              currentTurn: 10,
            },
          });

          // Emit to Leaderboard service
          await this.emitMatchResult(
            matchId,
            match.playerAId,
            match.playerBId,
            newPlayerAScore,
            newPlayerBScore,
            traceId,
          );

          // Emit match summary to History service
          await this.emitMatchSummary(
            matchId,
            match.playerAId,
            match.playerBId,
            winnerId,
            newPlayerAScore,
            newPlayerBScore,
          );

          return {
            accepted: true,
            turnNumber: match.currentTurn,
            outcome,
            matchCompleted: true,
            finalScores: {
              playerAScore: newPlayerAScore,
              playerBScore: newPlayerBScore,
            },
          };
        } else {
          // Move to next turn
          await tx.match.update({
            where: { id: matchId },
            data: {
              currentTurn: match.currentTurn + 1,
              nextPlayerId: match.playerAId, // Player A always starts each turn
              scoreA: newPlayerAScore,
              scoreB: newPlayerBScore,
              turnStartedAt: new Date(), // Reset timer for next turn
            },
          });

          return {
            accepted: true,
            turnNumber: match.currentTurn,
            outcome,
            nextPlayerId: match.playerAId,
            matchCompleted: false,
          };
        }
      } else {
        // Waiting for other player
        const opponentId = isPlayerA ? match.playerBId : match.playerAId;

        await tx.match.update({
          where: { id: matchId },
          data: {
            nextPlayerId: opponentId,
            turnStartedAt: new Date(), // Reset timer for opponent's turn
          },
        });

        return {
          accepted: true,
          turnNumber: match.currentTurn,
          nextPlayerId: opponentId,
          matchCompleted: false,
        };
      }
    });
  }

  /**
   * Resolve turn outcome based on element superiority and power
   */
  private async resolveTurn(
    playerACardId: string,
    playerBCardId: string,
  ): Promise<TurnOutcome> {
    // Fetch card details
    const [cardA, cardB] = await Promise.all([
      this.getCardDetails(playerACardId),
      this.getCardDetails(playerBCardId),
    ]);

    // Element superiority rules: FIRE > EARTH > WATER > FIRE
    const elementOutcome = this.checkElementSuperiority(
      cardA.element,
      cardB.element,
    );

    if (elementOutcome !== null) {
      return elementOutcome;
    }

    // Same element - compare power
    if (cardA.power > cardB.power) {
      return TurnOutcome.A_WINS;
    } else if (cardB.power > cardA.power) {
      return TurnOutcome.B_WINS;
    } else {
      return TurnOutcome.DRAW;
    }
  }

  /**
   * Check element superiority: FIRE > EARTH > WATER > FIRE
   * Returns null if same element (power comparison needed)
   */
  private checkElementSuperiority(
    elementA: string,
    elementB: string,
  ): TurnOutcome | null {
    if (elementA === elementB) {
      return null; // Same element, need power comparison
    }

    if (elementA === 'FIRE' && elementB === 'EARTH') return TurnOutcome.A_WINS;
    if (elementA === 'FIRE' && elementB === 'WATER') return TurnOutcome.B_WINS;
    if (elementA === 'EARTH' && elementB === 'WATER') return TurnOutcome.A_WINS;
    if (elementA === 'EARTH' && elementB === 'FIRE') return TurnOutcome.B_WINS;
    if (elementA === 'WATER' && elementB === 'FIRE') return TurnOutcome.A_WINS;
    if (elementA === 'WATER' && elementB === 'EARTH') return TurnOutcome.B_WINS;

    return null; // Shouldn't reach here
  }

  /**
   * Get card details from Cards service
   */
  private async getCardDetails(cardId: string): Promise<Card> {
    try {
      const allCards = await this.cardsService.getAllCards();
      const card = allCards.find((c) => c.id === cardId);

      if (!card) {
        throw new Error(`Card ${cardId} not found in catalog`);
      }

      return card as Card;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Failed to fetch card ${cardId}: ${errorMessage}`);
      throw error;
    }
  }

  /**
   * Emit turn played event to History service
   */
  private async emitTurnEvent(
    matchId: string,
    playerAId: string,
    playerBId: string,
    turnNumber: number,
    playerACardId: string,
    playerBCardId: string,
    outcome: TurnOutcome,
    traceId: string,
  ): Promise<void> {
    try {
      // Generate unique idempotency key for this specific turn
      const turnIdempotencyKey = `${traceId}-turn-${turnNumber}`;
      await this.historyClient.emitTurnEvent(
        {
          matchId,
          playerAId,
          playerBId,
          turnNo: turnNumber,
          playerACard: playerACardId,
          playerBCard: playerBCardId,
          outcome,
        },
        turnIdempotencyKey,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(
        `Failed to emit turn event for match ${matchId}, turn ${turnNumber}: ${errorMessage}`,
      );
      // Don't throw - event emission is non-critical
    }
  }

  /**
   * Emit match result to Leaderboard service
   */
  private async emitMatchResult(
    matchId: string,
    playerAId: string,
    playerBId: string,
    playerAScore: number,
    playerBScore: number,
    traceId: string,
  ): Promise<void> {
    try {
      const isDraw = playerAScore === playerBScore;
      const winnerId = isDraw
        ? null
        : playerAScore > playerBScore
          ? playerAId
          : playerBId;
      const loserId = isDraw
        ? null
        : playerAScore > playerBScore
          ? playerBId
          : playerAId;

      await this.leaderboardClient.emitMatchResult(
        {
          matchId,
          winnerId,
          loserId,
          draw: isDraw,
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
    winnerId: string | null,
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
      const summaryIdempotencyKey = `${matchId}-summary`;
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

  /**
   * Handle gameplay timeout - auto-play random valid card
   */
  private async handleGameplayTimeout(
    tx: any,
    match: any,
    playerId: string,
    traceId?: string,
  ): Promise<string> {
    this.logger.warn(
      `[${traceId}] Gameplay timeout for player ${playerId} in match ${match.id}`,
    );

    // Get player's deck
    const playerDeck = match.selectedDecks.find((d) => d.playerId === playerId);

    if (!playerDeck) {
      throw new Error('Player deck not found');
    }

    const deckCards = playerDeck.cards as string[];
    const isPlayerA = playerId === match.playerAId;

    // Find cards that haven't been played yet
    const availableCards = deckCards.filter((cardId) => {
      const alreadyPlayed = match.turns.some(
        (t) =>
          (isPlayerA && t.cardA === cardId) ||
          (!isPlayerA && t.cardB === cardId),
      );
      return !alreadyPlayed;
    });

    if (availableCards.length === 0) {
      throw new Error('No cards available to play');
    }

    // Pick a random card
    const randomIndex = Math.floor(Math.random() * availableCards.length);
    return availableCards[randomIndex];
  }
}
