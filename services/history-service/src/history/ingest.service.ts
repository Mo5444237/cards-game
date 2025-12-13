import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TurnEventDto } from './dto/turn-event.dto';
import { MatchSummaryDto } from './dto/match-summary.dto';

@Injectable()
export class IngestService {
  private readonly logger = new Logger(IngestService.name);

  constructor(private prisma: PrismaService) {}

  async recordTurnEvent(
    turnEvent: TurnEventDto,
    idempotencyKey: string,
  ): Promise<void> {
    try {
      const existingRecord = await this.prisma.idempotencyRecord.findUnique({
        where: { idempotencyKey },
      });

      if (existingRecord) {
        return;
      }

      await this.prisma.$transaction(async (tx) => {
        let match = await tx.match.findUnique({
          where: { id: turnEvent.matchId },
        });

        if (!match) {
          match = await tx.match.create({
            data: {
              id: turnEvent.matchId,
              playerAId: turnEvent.playerAId,
              playerBId: turnEvent.playerBId,
              scoreA: 0,
              scoreB: 0,
              winnerId: null,
              status: 'COMPLETED',
            },
          });
        }
        await tx.turnEvent.create({
          data: {
            matchId: turnEvent.matchId,
            turnNo: turnEvent.turnNo,
            playerACard: turnEvent.playerACard,
            playerBCard: turnEvent.playerBCard,
            outcome: turnEvent.outcome,
          },
        });

        await tx.idempotencyRecord.create({
          data: {
            idempotencyKey,
            matchId: turnEvent.matchId,
            operation: 'turn_event',
          },
        });
      });

      this.logger.log(
        `Turn event recorded: matchId=${turnEvent.matchId}, turnNo=${turnEvent.turnNo}`,
      );
    } catch (error) {
      if (error.code === 'P2002') {
        this.logger.warn(
          `Duplicate turn event detected: matchId=${turnEvent.matchId}, turnNo=${turnEvent.turnNo}`,
        );
        return;
      }
      this.logger.error('Failed to record turn event', error);
      throw error;
    }
  }

  async recordMatchSummary(
    summary: MatchSummaryDto,
    idempotencyKey: string,
  ): Promise<void> {
    try {
      const existingRecord = await this.prisma.idempotencyRecord.findUnique({
        where: { idempotencyKey },
      });

      if (existingRecord) {
        return;
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.match.upsert({
          where: { id: summary.matchId },
          update: {
            playerAId: summary.playerAId,
            playerBId: summary.playerBId,
            winnerId: summary.winnerId,
            scoreA: summary.scoreA,
            scoreB: summary.scoreB,
            status: 'COMPLETED',
          },
          create: {
            id: summary.matchId,
            playerAId: summary.playerAId,
            playerBId: summary.playerBId,
            winnerId: summary.winnerId,
            scoreA: summary.scoreA,
            scoreB: summary.scoreB,
            status: 'COMPLETED',
          },
        });

        await tx.idempotencyRecord.create({
          data: {
            idempotencyKey,
            matchId: summary.matchId,
            operation: 'match_summary',
          },
        });
      });
    } catch (error) {
      this.logger.error('Failed to record match summary', error);
      throw error;
    }
  }
}
