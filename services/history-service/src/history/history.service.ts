import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MatchSummaryDto } from './dto/match-summary.dto';
import { PaginatedMatchesResponseDto } from './dto/paginated-matches-response.dto';
import { TurnOutcome } from './enums';

@Injectable()
export class HistoryService {
  private readonly logger = new Logger(HistoryService.name);

  constructor(private prisma: PrismaService) {}

  async findMatchById(
    matchId: string,
    requestingPlayerId: string,
  ): Promise<MatchSummaryDto> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        turns: {
          orderBy: { turnNo: 'asc' },
        },
      },
    });

    if (!match) {
      throw new NotFoundException({
        error: {
          code: 'match_not_found',
          message: `Match with ID ${matchId} not found`,
        },
      });
    }

    if (
      match.playerAId !== requestingPlayerId &&
      match.playerBId !== requestingPlayerId
    ) {
      throw new ForbiddenException({
        error: {
          code: 'forbidden',
          message: 'You do not have permission to view this match',
        },
      });
    }

    return {
      matchId: match.id,
      playerAId: match.playerAId,
      playerBId: match.playerBId,
      winnerId: match.winnerId,
      scoreA: match.scoreA,
      scoreB: match.scoreB,
      turns: match.turns.map((turn) => ({
        matchId: turn.matchId,
        playerAId: match.playerAId,
        playerBId: match.playerBId,
        turnNo: turn.turnNo,
        playerACard: turn.playerACard,
        playerBCard: turn.playerBCard,
        outcome: turn.outcome as TurnOutcome,
      })),
    };
  }

  async findMatchesForPlayer(
    playerId: string,
    page: number = 1,
    pageSize: number = 10,
  ): Promise<PaginatedMatchesResponseDto<MatchSummaryDto>> {
    const skip = (page - 1) * pageSize;

    const [matches, total] = await Promise.all([
      this.prisma.match.findMany({
        where: {
          OR: [{ playerAId: playerId }, { playerBId: playerId }],
        },
        include: {
          turns: {
            orderBy: { turnNo: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.match.count({
        where: {
          OR: [{ playerAId: playerId }, { playerBId: playerId }],
        },
      }),
    ]);

    const items = matches.map((match) => ({
      matchId: match.id,
      playerAId: match.playerAId,
      playerBId: match.playerBId,
      winnerId: match.winnerId,
      scoreA: match.scoreA,
      scoreB: match.scoreB,
      turns: match.turns.map((turn) => ({
        matchId: turn.matchId,
        playerAId: match.playerAId,
        playerBId: match.playerBId,
        turnNo: turn.turnNo,
        playerACard: turn.playerACard,
        playerBCard: turn.playerBCard,
        outcome: turn.outcome as TurnOutcome,
      })),
    }));

    return {
      items,
      page,
      pageSize,
      total,
    };
  }
}
