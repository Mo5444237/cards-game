import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { MatchService } from './match.service';
import { JwtAuthGuard } from '../common/guards';
import { CurrentUser, IdempotencyKey } from '../common/decorators';
import {
  CreateMatchDto,
  MatchCreatedDto,
  MatchStartedDto,
  MatchStateDto,
} from './dto';

@ApiTags('matches')
@Controller('matches')
export class MatchController {
  constructor(private readonly matchService: MatchService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a new match (internal - from Matchmaking)',
    description: 'Creates a match and initializes 10 empty turns',
  })
  async createMatch(
    @Body() createDto: CreateMatchDto,
    @IdempotencyKey() idempotencyKey: string,
    @Req() request: any,
  ): Promise<MatchCreatedDto> {
    const traceId = request.correlationId;
    return this.matchService.createMatch(createDto, traceId);
  }

  @Post(':id/start')
  @ApiOperation({
    summary: 'Start match and initialize draft',
    description:
      'Transitions match to SUBSET_SELECTION and generates 24-card draft pool',
  })
  async startMatch(
    @Param('id') matchId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Req() request: any,
  ): Promise<MatchStartedDto> {
    const traceId = request.correlationId;
    return this.matchService.startMatch(matchId, traceId);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get current match state',
    description: 'Returns match status, scores, and used cards for a player',
  })
  async getMatch(
    @Param('id') matchId: string,
    @CurrentUser('sub') userId: string,
    @Req() request: any,
  ): Promise<MatchStateDto> {
    const traceId = request.correlationId;
    return this.matchService.getMatchState(matchId, userId, traceId);
  }
}
