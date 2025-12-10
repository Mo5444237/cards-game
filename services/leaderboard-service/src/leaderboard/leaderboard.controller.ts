import {
  Controller,
  Get,
  Query,
  UseGuards,
  Request,
  Logger,
  NotFoundException,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { LeaderboardService } from './leaderboard.service';
import { PlayerStatsDto } from './dto';
import { JwtAuthGuard } from '../common/guards';

@Controller('leaderboard')
export class LeaderboardController {
  private readonly logger = new Logger(LeaderboardController.name);

  constructor(private leaderboardService: LeaderboardService) {}

  @Get('top')
  @UseGuards(JwtAuthGuard)
  async getTopPlayers(
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ): Promise<{ items: PlayerStatsDto[] }> {
    this.logger.log(`Fetching top ${limit} players`);

    const items = await this.leaderboardService.getTopPlayers(limit);

    return { items };
  }

  @Get('players/me')
  @UseGuards(JwtAuthGuard)
  async getMyStats(@Request() req: any): Promise<PlayerStatsDto> {
    const playerId = req.user?.sub;

    if (!playerId) {
      throw new NotFoundException({
        error: {
          code: 'player_not_found',
          message: 'Player ID not found in token',
        },
      });
    }

    this.logger.log(`Fetching stats for player: ${playerId}`);

    const stats = await this.leaderboardService.getPlayerStats(playerId);

    if (!stats) {
      throw new NotFoundException({
        error: {
          code: 'player_not_found',
          message: 'Player stats not found',
        },
      });
    }

    return stats;
  }

  @Get('players/:playerId')
  @UseGuards(JwtAuthGuard)
  async getPlayerStats(
    @Query('playerId') playerId: string,
  ): Promise<PlayerStatsDto> {
    if (!playerId) {
      throw new NotFoundException({
        error: {
          code: 'missing_player_id',
          message: 'Player ID is required',
        },
      });
    }

    this.logger.log(`Fetching stats for player: ${playerId}`);

    const stats = await this.leaderboardService.getPlayerStats(playerId);

    if (!stats) {
      throw new NotFoundException({
        error: {
          code: 'player_not_found',
          message: 'Player stats not found',
        },
      });
    }

    return stats;
  }
}
