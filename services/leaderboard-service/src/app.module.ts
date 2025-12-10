import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { TerminusModule } from '@nestjs/terminus';
import { PrismaService } from './prisma/prisma.service';
import { HealthController } from './health/health.controller';
import { IngestController } from './leaderboard/ingest.controller';
import { LeaderboardController } from './leaderboard/leaderboard.controller';
import { IngestService } from './leaderboard/ingest.service';
import { LeaderboardService } from './leaderboard/leaderboard.service';
import { JwtAuthGuard, InternalLeaderboardGuard } from './common/guards';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    HttpModule,
    TerminusModule,
  ],
  controllers: [HealthController, IngestController, LeaderboardController],
  providers: [
    PrismaService,
    IngestService,
    LeaderboardService,
    JwtAuthGuard,
    InternalLeaderboardGuard,
  ],
})
export class AppModule {}
