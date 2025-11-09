import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { LeaderboardClientService } from './leaderboard-client.service';

@Module({
  imports: [HttpModule],
  providers: [LeaderboardClientService],
  exports: [LeaderboardClientService],
})
export class LeaderboardModule {}
