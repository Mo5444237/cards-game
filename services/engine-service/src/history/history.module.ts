import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { HistoryClientService } from './history-client.service';

@Module({
  imports: [HttpModule],
  providers: [HistoryClientService],
  exports: [HistoryClientService],
})
export class HistoryModule {}
