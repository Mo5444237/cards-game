import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { CardsModule } from './cards/cards.module';
import { HistoryModule } from './history/history.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { MatchModule } from './match/match.module';
import { DraftModule } from './draft/draft.module';
import { GameplayModule } from './gameplay/gameplay.module';
import { IdempotencyMiddleware } from './common/middleware';
import { AuthModule } from './common/auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    AuthModule,
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
    PrismaModule,
    HealthModule,
    CardsModule,
    HistoryModule,
    LeaderboardModule,
    MatchModule,
    DraftModule,
    GameplayModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(IdempotencyMiddleware).forRoutes('*'); // Apply to all routes
  }
}
