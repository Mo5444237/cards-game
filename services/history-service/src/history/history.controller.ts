import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
  Request,
  Logger,
} from '@nestjs/common';
import { HistoryService } from './history.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PaginationQueryDto } from './dto/pagination-query.dto';
import { JwtPayload } from '../common/types/jwt.types';

interface RequestWithUser {
  user: JwtPayload;
}

@Controller('history')
@UseGuards(JwtAuthGuard)
export class HistoryController {
  private readonly logger = new Logger(HistoryController.name);

  constructor(private readonly historyService: HistoryService) {}

  @Get('matches/:matchId')
  async getMatch(
    @Param('matchId') matchId: string,
    @Request() req: RequestWithUser,
  ) {
    return this.historyService.findMatchById(matchId, req.user.sub);
  }

  @Get('players/me/matches')
  async getMyMatches(
    @Query() query: PaginationQueryDto,
    @Request() req: RequestWithUser,
  ) {
    return this.historyService.findMatchesForPlayer(
      req.user.sub,
      query.page,
      query.pageSize,
    );
  }

  @Get('players/:playerId/matches')
  async getPlayerMatches(
    @Param('playerId') playerId: string,
    @Query() query: PaginationQueryDto,
    @Request() req: RequestWithUser,
  ) {
    if (playerId !== req.user.sub) {
      this.logger.warn(
        `Player ${req.user.sub} attempted to access matches for player ${playerId}`,
      );
      playerId = req.user.sub;
    }

    return this.historyService.findMatchesForPlayer(
      playerId,
      query.page,
      query.pageSize,
    );
  }
}
