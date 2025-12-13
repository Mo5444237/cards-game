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
import { TurnEventDto } from './dto/turn-event.dto';
import { MatchSummaryDto } from './dto/match-summary.dto';
import { InternalHistoryGuard } from '../common/guards/internal-history.guard';

@Controller('ingest')
@UseGuards(InternalHistoryGuard)
export class IngestController {
  private readonly logger = new Logger(IngestController.name);

  constructor(private readonly ingestService: IngestService) {}

  @Post('move')
  async recordMove(
    @Body() turnEvent: TurnEventDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException({
        error: {
          code: 'missing_idempotency_key',
          message: 'Idempotency-Key header is required',
        },
      });
    }

    await this.ingestService.recordTurnEvent(turnEvent, idempotencyKey);

    return {
      success: true,
      message: 'Turn event recorded successfully',
    };
  }

  @Post('summary')
  async recordSummary(
    @Body() summary: MatchSummaryDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException({
        error: {
          code: 'missing_idempotency_key',
          message: 'Idempotency-Key header is required',
        },
      });
    }

    await this.ingestService.recordMatchSummary(summary, idempotencyKey);

    return {
      success: true,
      message: 'Match summary recorded successfully',
    };
  }
}
