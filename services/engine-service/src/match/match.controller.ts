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
import {
  JwtAuthGuard,
  InternalMatchmakingGuard,
  JwtOrInternalGuard,
} from '../common/guards';
import { CurrentUser, IdempotencyKey } from '../common/decorators';
import {
  CreateMatchDto,
  MatchCreatedDto,
  MatchStartedDto,
  MatchStateDto,
  SurrenderResponseDto,
} from './dto';

@ApiTags('matches')
@Controller('matches')
export class MatchController {
  constructor(private readonly matchService: MatchService) {}

  @Post()
  @UseGuards(InternalMatchmakingGuard)
  @ApiOperation({
    summary: 'Create a new match (internal - from Matchmaking)',
    description:
      'Creates a match and initializes 10 empty turns. Internal endpoint - requires X-Internal-Secret header.',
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
  @UseGuards(JwtOrInternalGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Start match and initialize draft',
    description:
      'Transitions match to SUBSET_SELECTION and generates 24-card draft pool. Accepts either JWT token (Bearer) or X-Internal-Secret header.',
  })
  async startMatch(
    @Param('id') matchId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Req() request: any,
  ): Promise<MatchStartedDto> {
    const traceId = request.correlationId;
    return this.matchService.startMatchInternal(matchId, traceId);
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

  @Post(':id/surrender')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Surrender match',
    description:
      'Player forfeits the match. Opponent is declared winner. Match status becomes COMPLETED.',
  })
  async surrenderMatch(
    @Param('id') matchId: string,
    @CurrentUser('sub') userId: string,
    @Req() request: any,
  ): Promise<SurrenderResponseDto> {
    const traceId = request.correlationId;
    return this.matchService.surrenderMatch(matchId, userId, traceId);
  }
}
