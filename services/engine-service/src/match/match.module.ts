import { Module } from '@nestjs/common';
import { MatchController } from './match.controller';
import { MatchService } from './match.service';
import { CardsModule } from '../cards/cards.module';
import { HistoryModule } from '../history/history.module';
import { LeaderboardModule } from '../leaderboard/leaderboard.module';

@Module({
  imports: [CardsModule, HistoryModule, LeaderboardModule],
  controllers: [MatchController],
  providers: [MatchService],
  exports: [MatchService],
})
export class MatchModule {}
