import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { EngineClientService } from './engine-client.service';

@Module({
  imports: [
    HttpModule.register({
      timeout: 5000, // 5 second timeout
      maxRedirects: 0,
    }),
  ],
  providers: [EngineClientService],
  exports: [EngineClientService],
})
export class EngineModule {}
