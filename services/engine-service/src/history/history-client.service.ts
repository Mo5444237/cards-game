import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface TurnEventDto {
  matchId: string;
  turnNo: number;
  playerACard: string;
  playerBCard: string;
  outcome: 'A_WINS' | 'B_WINS' | 'DRAW';
}

export interface MatchSummaryDto {
  matchId: string;
  playerAId: string;
  playerBId: string;
  winnerId: string | null;
  scoreA: number;
  scoreB: number;
  turns: TurnEventDto[];
}

@Injectable()
export class HistoryClientService {
  private readonly logger = new Logger(HistoryClientService.name);
  private readonly historyUrl: string;
  private readonly useMockHistory: boolean;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.historyUrl =
      this.configService.get<string>('HISTORY_INTERNAL_URL') ||
      'http://history-service:3000';

    // Allow mock mode via environment variable
    this.useMockHistory =
      this.configService.get<string>('USE_MOCK_HISTORY') === 'true' ||
      this.configService.get<string>('NODE_ENV') === 'development';

    if (this.useMockHistory) {
      this.logger.warn('Using MOCK history service (USE_MOCK_HISTORY=true)');
    }
  }

  async emitTurnEvent(
    turnEvent: TurnEventDto,
    idempotencyKey: string,
  ): Promise<void> {
    // If mock mode, just log and return
    if (this.useMockHistory) {
      this.logger.log(
        `MOCK: Would emit turn event for match ${turnEvent.matchId}, turn ${turnEvent.turnNo} (outcome: ${turnEvent.outcome})`,
      );
      return;
    }

    try {
      await firstValueFrom(
        this.httpService.post(`${this.historyUrl}/ingest/move`, turnEvent, {
          headers: {
            'Idempotency-Key': idempotencyKey,
            'Content-Type': 'application/json',
          },
          timeout: 5000, // 5 second timeout
        }),
      );
      this.logger.log(
        `Emitted turn event for match ${turnEvent.matchId}, turn ${turnEvent.turnNo}`,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(
        `Failed to emit turn event to ${this.historyUrl}: ${errorMessage}`,
      );
      // Don't throw - history is non-critical
    }
  }

  async emitMatchSummary(
    summary: MatchSummaryDto,
    idempotencyKey: string,
  ): Promise<void> {
    // If mock mode, just log and return
    if (this.useMockHistory) {
      this.logger.log(
        `MOCK: Would emit match summary for match ${summary.matchId} (winner: ${summary.winnerId || 'DRAW'})`,
      );
      return;
    }

    try {
      await firstValueFrom(
        this.httpService.post(`${this.historyUrl}/ingest/summary`, summary, {
          headers: {
            'Idempotency-Key': idempotencyKey,
            'Content-Type': 'application/json',
          },
          timeout: 5000, // 5 second timeout
        }),
      );
      this.logger.log(`✅ Emitted match summary for match ${summary.matchId}`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(
        `Failed to emit match summary to ${this.historyUrl}: ${errorMessage}`,
      );
      // Don't throw - history is non-critical
    }
  }
}
