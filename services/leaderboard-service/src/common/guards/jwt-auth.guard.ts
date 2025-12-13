import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import * as jwt from 'jsonwebtoken';
import { JwtPayload } from '../types/jwt.types';
import { firstValueFrom } from 'rxjs';
import * as https from 'https';
import jwkToPem from 'jwk-to-pem';

interface RequestWithUser {
  headers: {
    authorization?: string;
    [key: string]: string | string[] | undefined;
  };
  user?: JwtPayload;
}

interface JWK {
  kid: string;
  kty: string;
  use: string;
  alg: string;
  n: string;
  e: string;
}

interface JWKSResponse {
  keys: JWK[];
}

@Injectable()
export class JwtAuthGuard implements CanActivate, OnModuleInit {
  private readonly logger = new Logger(JwtAuthGuard.name);
  private publicKey: string = '';
  private jwksUrl: string;
  private useJwks: boolean;

  constructor(
    private configService: ConfigService,
    private httpService: HttpService,
  ) {
    this.jwksUrl = this.configService.get<string>('JWKS_URL', '');
    this.useJwks = !!this.jwksUrl;

    if (!this.useJwks) {
      this.logger.warn(
        'JWKS_URL not configured, will attempt to load static public key',
      );
    }
  }

  async onModuleInit() {
    if (this.useJwks) {
      await this.fetchJWKS();
      setInterval(
        () => {
          this.fetchJWKS();
        },
        60 * 60 * 1000,
      );
    }
  }

  private async fetchJWKS(): Promise<void> {
    try {
      this.logger.log(`Fetching JWKS from ${this.jwksUrl}`);
      const response = await firstValueFrom(
        this.httpService.get<JWKSResponse>(this.jwksUrl, {
          timeout: 5000,
          httpsAgent: new https.Agent({
            rejectUnauthorized: false,
          }),
        }),
      );

      if (
        response.data &&
        response.data.keys &&
        response.data.keys.length > 0
      ) {
        const jwk = response.data.keys[0];
        this.publicKey = this.jwkToPem(jwk);
        this.logger.log('Successfully fetched and converted JWKS to PEM');
      }
    } catch (error) {
      this.logger.error(`Failed to fetch JWKS: ${error.message}`);
    }
  }

  private jwkToPem(jwk: JWK): string {
    return jwkToPem(jwk as any);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const authHeader = request.headers.authorization;

    if (!authHeader) {
      throw new UnauthorizedException({
        error: {
          code: 'missing_token',
          message: 'Authorization header is required',
        },
      });
    }

    const token = authHeader.replace('Bearer ', '');

    try {
      if (!this.publicKey) {
        throw new UnauthorizedException({
          error: {
            code: 'invalid_token',
            message: 'Public key not available for token verification',
          },
        });
      }

      const decoded = jwt.verify(token, this.publicKey, {
        algorithms: ['RS256'],
      }) as JwtPayload;

      request.user = decoded;
      return true;
    } catch (error) {
      this.logger.warn(`Token verification failed: ${error.message}`);
      throw new UnauthorizedException({
        error: {
          code: 'invalid_token',
          message: 'Invalid or expired token',
        },
      });
    }
  }
}
