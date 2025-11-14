import { Module } from '@nestjs/common';
import { GameplayController } from './gameplay.controller';
import { GameplayService } from './gameplay.service';
import { MatchModule } from '../match/match.module';
import { HistoryModule } from '../history/history.module';
import { LeaderboardModule } from '../leaderboard/leaderboard.module';
import { CardsModule } from '../cards/cards.module';

@Module({
  imports: [MatchModule, HistoryModule, LeaderboardModule, CardsModule],
  controllers: [GameplayController],
  providers: [GameplayService],
})
export class GameplayModule {}
