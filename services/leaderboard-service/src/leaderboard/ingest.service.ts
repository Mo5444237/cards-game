import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MatchResultDto } from './dto';

@Injectable()
export class IngestService {
  private readonly logger = new Logger(IngestService.name);

  constructor(private prisma: PrismaService) {}

  async processMatchResult(
    result: MatchResultDto,
    idempotencyKey: string,
  ): Promise<void> {
    this.logger.log(
      `Processing match result: ${result.matchId} (idempotency: ${idempotencyKey})`,
    );

    const existingMatch = await this.prisma.processedMatch.findUnique({
      where: { matchId: result.matchId },
    });

    if (existingMatch) {
      this.logger.log(
        `Match ${result.matchId} already processed, skipping (idempotent)`,
      );
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.processedMatch.create({
        data: {
          matchId: result.matchId,
          winnerId: result.winnerId,
          loserId: result.loserId,
          draw: result.draw,
        },
      });

      const now = new Date();

      if (result.draw) {
        if (result.winnerId) {
          await this.updatePlayerStats(
            tx,
            result.winnerId,
            { draws: 1, matchesPlayed: 1, score: 1 },
            now,
          );
        }
        if (result.loserId) {
          await this.updatePlayerStats(
            tx,
            result.loserId,
            { draws: 1, matchesPlayed: 1, score: 1 },
            now,
          );
        }
      } else {
        if (result.winnerId) {
          await this.updatePlayerStats(
            tx,
            result.winnerId,
            { wins: 1, matchesPlayed: 1, score: 3 },
            now,
          );
        }
        if (result.loserId) {
          await this.updatePlayerStats(
            tx,
            result.loserId,
            { losses: 1, matchesPlayed: 1, score: 0 },
            now,
          );
        }
      }
    });

    this.logger.log(`Successfully processed match result: ${result.matchId}`);
  }

  private async updatePlayerStats(
    tx: any,
    playerId: string,
    increments: {
      wins?: number;
      losses?: number;
      draws?: number;
      matchesPlayed: number;
      score: number;
    },
    lastMatchAt: Date,
  ): Promise<void> {
    await tx.playerStats.upsert({
      where: { playerId },
      create: {
        playerId,
        matchesPlayed: increments.matchesPlayed,
        wins: increments.wins || 0,
        losses: increments.losses || 0,
        draws: increments.draws || 0,
        score: increments.score,
        lastMatchAt,
      },
      update: {
        matchesPlayed: { increment: increments.matchesPlayed },
        wins: { increment: increments.wins || 0 },
        losses: { increment: increments.losses || 0 },
        draws: { increment: increments.draws || 0 },
        score: { increment: increments.score },
        lastMatchAt,
      },
    });
  }
}
