import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { JwtPayload } from '../types/jwt.types';
import * as fs from 'fs';
import * as path from 'path';

interface RequestWithUser {
  headers: {
    authorization?: string;
    [key: string]: string | string[] | undefined;
  };
  user?: JwtPayload;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);
  private publicKey: string;

  constructor(private configService: ConfigService) {
    // Load public key for JWT verification
    const publicKeyPath = this.configService.get<string>(
      'JWT_PUBLIC_KEY_PATH',
      './keys/public.pem',
    );

    try {
      const absolutePath = path.resolve(publicKeyPath);
      this.publicKey = fs.readFileSync(absolutePath, 'utf8');
      this.logger.log('JWT public key loaded successfully');
    } catch (error) {
      this.logger.error('Failed to load JWT public key', error);
      // For development: use a mock key or throw error
      if (process.env.NODE_ENV === 'development') {
        this.logger.warn('Running in DEV mode without proper JWT key');
        this.publicKey = ''; // Will be handled in canActivate
      } else {
        throw new Error('JWT public key not found. Cannot start service.');
      }
    }
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const authHeader = request.headers['authorization'];

    if (!authHeader || typeof authHeader !== 'string') {
      throw new UnauthorizedException({
        error: {
          code: 'missing_token',
          message: 'Authorization header is required',
        },
      });
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      throw new UnauthorizedException({
        error: {
          code: 'invalid_token_format',
          message: 'Authorization header must be in format: Bearer <token>',
        },
      });
    }

    const token = parts[1];

    try {
      // For development without proper keys, use mock validation
      if (process.env.NODE_ENV === 'development' && !this.publicKey) {
        this.logger.warn('DEV MODE: Bypassing JWT verification');
        const decoded = jwt.decode(token);
        if (!decoded || typeof decoded === 'string' || !decoded.sub) {
          throw new Error('Invalid token structure');
        }
        request.user = decoded as JwtPayload;
        return true;
      }

      // Verify JWT with public key
      const decoded = jwt.verify(token, this.publicKey, {
        algorithms: ['RS256'], // Assuming RSA signature
        // issuer: 'auth-service', // Uncomment when auth service is ready
        // audience: 'matchmaking-service', // Uncomment when configured
      });

      if (typeof decoded === 'string') {
        throw new Error('Invalid token payload');
      }

      // Attach user payload to request
      request.user = decoded as JwtPayload;

      return true;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new UnauthorizedException({
          error: {
            code: 'token_expired',
            message: 'Access token has expired',
          },
        });
      }

      if (error instanceof jwt.JsonWebTokenError) {
        throw new UnauthorizedException({
          error: {
            code: 'invalid_token',
            message: 'Invalid access token',
          },
        });
      }

      this.logger.error('JWT verification failed', error);
      throw new UnauthorizedException({
        error: {
          code: 'unauthorized',
          message: 'Authentication failed',
        },
      });
    }
  }
}
