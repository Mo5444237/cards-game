import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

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

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.leaderboardUrl =
      this.configService.get<string>('LEADERBOARD_INTERNAL_URL') ||
      'http://leaderboard-service:3000';

    // Allow mock mode via environment variable
    this.useMockLeaderboard =
      this.configService.get<string>('USE_MOCK_LEADERBOARD') === 'true' ||
      this.configService.get<string>('NODE_ENV') === 'development';

    if (this.useMockLeaderboard) {
      this.logger.warn(
        'Using MOCK leaderboard service (USE_MOCK_LEADERBOARD=true)',
      );
    }
  }

  async emitMatchResult(
    result: MatchResultDto,
    idempotencyKey: string,
  ): Promise<void> {
    // If mock mode, just log and return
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
            'Content-Type': 'application/json',
          },
          timeout: 5000, // 5 second timeout
        }),
      );
      this.logger.log(`Emitted match result for match ${result.matchId}`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(
        `Failed to emit match result to ${this.leaderboardUrl}: ${errorMessage}`,
      );
      // Don't throw - leaderboard is non-critical
    }
  }
}
