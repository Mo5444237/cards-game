import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HistoryController } from './history.controller';
import { HistoryService } from './history.service';
import { IngestController } from './ingest.controller';
import { IngestService } from './ingest.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { InternalHistoryGuard } from '../common/guards/internal-history.guard';

@Module({
  imports: [ConfigModule],
  controllers: [HistoryController, IngestController],
  providers: [
    HistoryService,
    IngestService,
    JwtAuthGuard,
    InternalHistoryGuard,
  ],
  exports: [HistoryService, IngestService],
})
export class HistoryModule {}
