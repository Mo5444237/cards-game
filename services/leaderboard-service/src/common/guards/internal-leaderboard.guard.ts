import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class InternalLeaderboardGuard implements CanActivate {
  private readonly logger = new Logger(InternalLeaderboardGuard.name);
  private readonly internalSecret: string;

  constructor(private configService: ConfigService) {
    this.internalSecret = this.configService.get<string>(
      'INTERNAL_LEADERBOARD_SECRET',
      '',
    );
    if (!this.internalSecret) {
      this.logger.warn(
        'INTERNAL_LEADERBOARD_SECRET not configured - internal endpoints are not secured',
      );
    }
  }

  canActivate(context: ExecutionContext): boolean {
    if (!this.internalSecret) {
      this.logger.warn(
        'Internal secret not configured, allowing request through',
      );
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const secretHeader = request.headers['x-internal-secret'];

    if (!secretHeader) {
      throw new UnauthorizedException({
        error: {
          code: 'missing_internal_secret',
          message: 'X-Internal-Secret header is required',
        },
      });
    }

    if (secretHeader !== this.internalSecret) {
      throw new UnauthorizedException({
        error: {
          code: 'invalid_internal_secret',
          message: 'Invalid internal secret',
        },
      });
    }

    return true;
  }
}
