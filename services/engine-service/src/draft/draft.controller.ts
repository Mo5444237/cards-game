import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DraftService } from './draft.service';
import { JwtAuthGuard } from '../common/guards';
import { CurrentUser, IdempotencyKey } from '../common/decorators';
import { MakePickDto, DraftSnapshotDto, PickResponseDto } from './dto';

@ApiTags('draft')
@Controller('matches/:matchId')
export class DraftController {
  constructor(private readonly draftService: DraftService) {}

  @Get('draft')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get current draft state',
    description: 'Returns draft pool, picks, and timer information',
  })
  async getDraftState(
    @Param('matchId') matchId: string,
    @Req() request: any,
  ): Promise<DraftSnapshotDto> {
    const traceId = request.correlationId;
    return this.draftService.getDraftSnapshot(matchId, traceId);
  }

  @Post('draft/pick')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Make a draft pick',
    description: 'Pick a card during snake draft phase',
  })
  async makePick(
    @Param('matchId') matchId: string,
    @Body() pickDto: MakePickDto,
    @CurrentUser('sub') userId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Req() request: any,
  ): Promise<PickResponseDto> {
    const traceId = request.correlationId;
    return this.draftService.makePick(matchId, userId, pickDto.cardId, traceId);
  }
}
