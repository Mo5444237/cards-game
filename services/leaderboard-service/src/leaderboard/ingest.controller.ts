import {
  Controller,
  Post,
  Body,
  Headers,
  UseGuards,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { IngestService } from './ingest.service';
import { MatchResultDto } from './dto';
import { InternalLeaderboardGuard } from '../common/guards';

@Controller('ingest')
@UseGuards(InternalLeaderboardGuard)
export class IngestController {
  private readonly logger = new Logger(IngestController.name);

  constructor(private ingestService: IngestService) {}

  @Post('result')
  async ingestMatchResult(
    @Body() matchResult: MatchResultDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ): Promise<{ message: string }> {
    if (!idempotencyKey) {
      throw new BadRequestException({
        error: {
          code: 'missing_idempotency_key',
          message: 'Idempotency-Key header is required',
        },
      });
    }

    this.logger.log(
      `Received match result for matchId: ${matchResult.matchId}`,
    );

    await this.ingestService.processMatchResult(matchResult, idempotencyKey);

    return {
      message: 'Match result processed successfully',
    };
  }
}
