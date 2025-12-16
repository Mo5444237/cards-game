import { Module, Global } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { InternalMatchmakingGuard } from './guards/internal-matchmaking.guard';
import { JwtOrInternalGuard } from './guards/jwt-or-internal.guard';

@Global()
@Module({
  imports: [
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
    ConfigModule,
  ],
  providers: [JwtAuthGuard, InternalMatchmakingGuard, JwtOrInternalGuard],
  exports: [
    JwtAuthGuard,
    InternalMatchmakingGuard,
    JwtOrInternalGuard,
    HttpModule,
  ],
})
export class AuthModule {}
