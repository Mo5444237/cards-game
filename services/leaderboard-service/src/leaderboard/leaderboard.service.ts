import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlayerStatsDto } from './dto';

@Injectable()
export class LeaderboardService {
  private readonly logger = new Logger(LeaderboardService.name);

  constructor(private prisma: PrismaService) {}

  async getTopPlayers(limit: number = 10): Promise<PlayerStatsDto[]> {
    const maxLimit = Math.min(limit, 100);

    const players = await this.prisma.playerStats.findMany({
      take: maxLimit,
      orderBy: [
        { score: 'desc' },
        { wins: 'desc' },
        { matchesPlayed: 'asc' },
      ],
    });

    return players.map((player, index) => ({
      playerId: player.playerId,
      matchesPlayed: player.matchesPlayed,
      wins: player.wins,
      losses: player.losses,
      draws: player.draws,
      score: player.score,
      rank: index + 1,
    }));
  }

  async getPlayerStats(playerId: string): Promise<PlayerStatsDto | null> {
    const player = await this.prisma.playerStats.findUnique({
      where: { playerId },
    });

    if (!player) {
      return null;
    }

    const rank = await this.getPlayerRank(playerId);

    return {
      playerId: player.playerId,
      matchesPlayed: player.matchesPlayed,
      wins: player.wins,
      losses: player.losses,
      draws: player.draws,
      score: player.score,
      rank,
    };
  }

  async getPlayerRank(playerId: string): Promise<number | null> {
    const player = await this.prisma.playerStats.findUnique({
      where: { playerId },
    });

    if (!player) {
      return null;
    }

    const higherRankedCount = await this.prisma.playerStats.count({
      where: {
        OR: [
          { score: { gt: player.score } },
          {
            AND: [
              { score: player.score },
              { wins: { gt: player.wins } },
            ],
          },
          {
            AND: [
              { score: player.score },
              { wins: player.wins },
              { matchesPlayed: { lt: player.matchesPlayed } },
            ],
          },
        ],
      },
    });

    return higherRankedCount + 1;
  }
}
