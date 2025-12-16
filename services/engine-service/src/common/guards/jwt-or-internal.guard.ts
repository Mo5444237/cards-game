import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';
import { InternalMatchmakingGuard } from './internal-matchmaking.guard';

/**
 * Guard that accepts either JWT authentication OR internal secret authentication.
 * Useful for endpoints that can be called both by external users (with JWT)
 * and by internal services (with X-Internal-Secret).
 */
@Injectable()
export class JwtOrInternalGuard implements CanActivate {
  private readonly logger = new Logger(JwtOrInternalGuard.name);

  constructor(
    private readonly jwtGuard: JwtAuthGuard,
    private readonly internalGuard: InternalMatchmakingGuard,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // Check if X-Internal-Secret header is present
    const hasInternalSecret = !!request.headers['x-internal-secret'];

    // If internal secret is provided, try internal authentication
    if (hasInternalSecret) {
      try {
        const result = this.internalGuard.canActivate(context);
        if (result) {
          this.logger.debug('Request authenticated via internal secret');
          return true;
        }
      } catch {
        // If internal auth fails, try JWT as fallback
        this.logger.debug('Internal secret authentication failed, trying JWT');
      }
    }

    // Otherwise, try JWT authentication
    try {
      const result = await this.jwtGuard.canActivate(context);
      if (result) {
        this.logger.debug('Request authenticated via JWT');
        return true;
      }
    } catch (error) {
      // JWT auth failed
      if (hasInternalSecret) {
        // Already tried internal secret, both failed
        throw new UnauthorizedException({
          error: {
            code: 'authentication_failed',
            message: 'Invalid authentication credentials',
          },
        });
      }
      // Re-throw JWT error
      throw error;
    }

    // Should not reach here, but just in case
    throw new UnauthorizedException({
      error: {
        code: 'authentication_required',
        message: 'Authentication required (JWT or Internal Secret)',
      },
    });
  }
}
