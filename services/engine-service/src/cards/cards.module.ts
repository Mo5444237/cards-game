import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { CardsService } from './cards.service';

@Module({
  imports: [HttpModule],
  providers: [CardsService],
  exports: [CardsService],
})
export class CardsModule {}
