import { Controller, Post, Get, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { GameplayService } from './gameplay.service';
import { JwtAuthGuard } from '../common/guards';
import { CurrentUser } from '../common/decorators';
import { PlayCardDto, PlayResponseDto, TurnStateDto } from './dto';
import { randomUUID } from 'crypto';

@ApiTags('gameplay')
@Controller('matches')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class GameplayController {
  constructor(private readonly gameplayService: GameplayService) {}

  @Get(':matchId/turn')
  @ApiOperation({ summary: 'Get current turn state' })
  async getTurnState(@Param('matchId') matchId: string): Promise<TurnStateDto> {
    return this.gameplayService.getTurnState(matchId);
  }

  @Post(':matchId/play')
  @ApiOperation({ summary: 'Play a card for current turn' })
  async playCard(
    @Param('matchId') matchId: string,
    @CurrentUser('sub') playerId: string,
    @Body() playDto: PlayCardDto,
  ): Promise<PlayResponseDto> {
    const traceId = randomUUID();
    return this.gameplayService.playCard(
      matchId,
      playerId,
      playDto.cardId,
      traceId,
    );
  }
}
