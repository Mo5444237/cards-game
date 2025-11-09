import { Module } from '@nestjs/common';
import { DraftController } from './draft.controller';
import { DraftService } from './draft.service';
import { CardsModule } from '../cards/cards.module';
import { MatchModule } from '../match/match.module';

@Module({
  imports: [CardsModule, MatchModule],
  controllers: [DraftController],
  providers: [DraftService],
  exports: [DraftService],
})
export class DraftModule {}
