import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';
import { EngineServiceUnavailableException } from '../common/exceptions/domain.exceptions';

interface CreateMatchRequest {
  playerAId: string;
  playerBId: string;
}

interface CreateMatchResponse {
  matchId: string;
  status: string;
}

interface StartMatchResponse {
  matchId: string;
  status: string;
  currentTurn: number;
}

@Injectable()
export class EngineClientService {
  private readonly logger = new Logger(EngineClientService.name);
  private readonly engineUrl: string;
  private readonly internalSecret: string;
  private readonly maxRetries = 2;
  private readonly retryDelay = 1000; // 1 second

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.engineUrl = this.configService.get<string>('ENGINE_SERVICE_URL') || '';

    this.internalSecret =
      this.configService.get<string>('INTERNAL_ENGINE_SECRET') || '';

    if (!this.internalSecret) {
      this.logger.warn(
        'INTERNAL_ENGINE_SECRET not configured - Engine service calls may fail',
      );
    }
  }

  async createMatch(
    playerAId: string,
    playerBId: string,
    correlationId?: string,
    idempotencyKey?: string,
  ): Promise<string> {
    const url = `${this.engineUrl}/matches`;
    const payload: CreateMatchRequest = { playerAId, playerBId };

    this.logger.log(
      `[${correlationId}] Creating match for players: ${playerAId}, ${playerBId}`,
    );

    try {
      const response = await this.retryRequest<CreateMatchResponse>(
        () =>
          firstValueFrom(
            this.httpService.post<CreateMatchResponse>(url, payload, {
              headers: this.buildHeaders(correlationId, idempotencyKey),
            }),
          ),
        correlationId,
      );

      this.logger.log(
        `[${correlationId}] Match created: ${response.data.matchId}`,
      );
      return response.data.matchId;
    } catch (error) {
      this.handleError(error, 'create match', correlationId);
      throw error; // TypeScript requirement
    }
  }

  async startMatch(
    matchId: string,
    correlationId?: string,
    idempotencyKey?: string,
  ): Promise<StartMatchResponse> {
    const url = `${this.engineUrl}/matches/${matchId}/start`;

    this.logger.log(`[${correlationId}] Starting match: ${matchId}`);

    try {
      const response = await this.retryRequest<StartMatchResponse>(
        () =>
          firstValueFrom(
            this.httpService.post<StartMatchResponse>(
              url,
              {},
              {
                headers: this.buildHeaders(correlationId, idempotencyKey),
              },
            ),
          ),
        correlationId,
      );

      this.logger.log(
        `[${correlationId}] Match started: ${matchId}, status: ${response.data.status}`,
      );
      return response.data;
    } catch (error) {
      this.handleError(error, 'start match', correlationId);
    }
  }

  private async retryRequest<T>(
    requestFn: () => Promise<{ data: T }>,
    correlationId?: string,
  ): Promise<{ data: T }> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await requestFn();
      } catch (error) {
        lastError = error as Error;

        // Don't retry on 4xx errors (client errors)
        if (this.isClientError(error)) {
          throw error;
        }

        // Only retry on network errors or 5xx errors
        if (attempt < this.maxRetries) {
          const delay = this.retryDelay * Math.pow(2, attempt); // Exponential backoff
          this.logger.warn(
            `[${correlationId}] Attempt ${attempt + 1} failed, retrying in ${delay}ms...`,
          );
          await this.sleep(delay);
        }
      }
    }

    // All retries failed
    throw new Error(lastError?.message || 'Request failed after retries');
  }

  private buildHeaders(
    correlationId?: string,
    idempotencyKey?: string,
  ): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (correlationId) {
      headers['X-Correlation-Id'] = correlationId;
    }

    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }

    // Add internal secret for service-to-service authentication
    if (this.internalSecret) {
      headers['X-Internal-Secret'] = this.internalSecret;
    }

    return headers;
  }

  private isClientError(error: unknown): boolean {
    if (error && typeof error === 'object' && 'response' in error) {
      const axiosError = error as AxiosError;
      return (
        axiosError.response?.status !== undefined &&
        axiosError.response.status >= 400 &&
        axiosError.response.status < 500
      );
    }
    return false;
  }

  private handleError(
    error: unknown,
    operation: string,
    correlationId?: string,
  ): never {
    if (error && typeof error === 'object' && 'response' in error) {
      const axiosError = error as AxiosError;
      const status = axiosError.response?.status;
      const message = axiosError.message;

      this.logger.error(
        `[${correlationId}] Engine Service error during ${operation}: ${status} - ${message}`,
      );

      throw new EngineServiceUnavailableException(
        `Failed to ${operation}: ${message}`,
        correlationId,
      );
    }

    // Network error or other unknown error
    this.logger.error(
      `[${correlationId}] Unexpected error during ${operation}:`,
      error,
    );

    throw new EngineServiceUnavailableException(
      `Failed to ${operation}: Network error`,
      correlationId,
    );
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
