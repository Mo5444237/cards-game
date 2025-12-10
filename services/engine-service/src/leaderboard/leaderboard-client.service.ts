import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import * as https from 'https';

export interface MatchResultDto {
  matchId: string;
  winnerId: string | null;
  loserId: string | null;
  draw: boolean;
}

@Injectable()
export class LeaderboardClientService {
  private readonly logger = new Logger(LeaderboardClientService.name);
  private readonly leaderboardUrl: string;
  private readonly useMockLeaderboard: boolean;
  private readonly internalSecret: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.leaderboardUrl =
      this.configService.get<string>('LEADERBOARD_SERVICE_URL') ||
      'https://leaderboard-service:3004';

    this.internalSecret =
      this.configService.get<string>('INTERNAL_LEADERBOARD_SECRET') || '';

    this.useMockLeaderboard =
      this.configService.get<string>('MOCK_LEADERBOARD') === 'true';

    if (this.useMockLeaderboard) {
      this.logger.warn(
        'Using MOCK leaderboard service (MOCK_LEADERBOARD=true)',
      );
    }
  }

  async emitMatchResult(
    result: MatchResultDto,
    idempotencyKey: string,
  ): Promise<void> {
    if (this.useMockLeaderboard) {
      this.logger.log(
        `MOCK: Would emit match result for match ${result.matchId} (winner: ${result.winnerId || 'DRAW'}, draw: ${result.draw})`,
      );
      return;
    }

    try {
      await firstValueFrom(
        this.httpService.post(`${this.leaderboardUrl}/ingest/result`, result, {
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
      this.logger.log(`Emitted match result for match ${result.matchId}`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      const errorDetails = (error as any)?.response?.data || '';
      this.logger.warn(
        `Failed to emit match result to ${this.leaderboardUrl}: ${errorMessage}. Details: ${JSON.stringify(errorDetails)}`,
      );
    }
  }
}
