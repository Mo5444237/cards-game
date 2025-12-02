import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import * as https from 'https';

export interface TurnEventDto {
  matchId: string;
  playerAId: string;
  playerBId: string;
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
  private readonly internalSecret: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.historyUrl =
      this.configService.get<string>('HISTORY_SERVICE_URL') ||
      'https://history-service:3003';

    this.internalSecret =
      this.configService.get<string>('INTERNAL_HISTORY_SECRET') || '';

    this.useMockHistory =
      this.configService.get<string>('MOCK_HISTORY') === 'true';

    if (this.useMockHistory) {
      this.logger.warn('Using MOCK history service (MOCK_HISTORY=true)');
    }
  }

  async emitTurnEvent(
    turnEvent: TurnEventDto,
    idempotencyKey: string,
  ): Promise<void> {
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
            'X-Internal-Secret': this.internalSecret,
            'Content-Type': 'application/json',
          },
          timeout: 5000,
          httpsAgent: new https.Agent({
            rejectUnauthorized: false,
          }),
        }),
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(
        `Failed to emit turn event to ${this.historyUrl}: ${errorMessage}`,
      );
    }
  }

  async emitMatchSummary(
    summary: MatchSummaryDto,
    idempotencyKey: string,
  ): Promise<void> {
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
            'X-Internal-Secret': this.internalSecret,
            'Content-Type': 'application/json',
          },
          timeout: 5000,
          httpsAgent: new https.Agent({
            rejectUnauthorized: false,
          }),
        }),
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      const errorDetails = (error as any)?.response?.data || '';
      this.logger.warn(
        `Failed to emit match summary to ${this.historyUrl}: ${errorMessage}. Details: ${JSON.stringify(errorDetails)}`,
      );
    }
  }
}
