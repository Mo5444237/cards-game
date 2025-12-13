import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { JwtPayload } from '../types/jwt.types';
import * as axios from 'axios';
import * as https from 'https';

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

  constructor(private configService: ConfigService) {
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
      const response = await axios.default.get<JWKSResponse>(this.jwksUrl, {
        timeout: 5000,
        httpsAgent: new https.Agent({
          rejectUnauthorized: false,
        }),
      });
      if (response.data.keys && response.data.keys.length > 0) {
        const jwk = response.data.keys[0];
        this.publicKey = this.jwkToPem(jwk);
        this.logger.log(
          `Successfully loaded public key from JWKS (kid: ${jwk.kid})`,
        );
      } else {
        throw new Error('No keys found in JWKS response');
      }
    } catch (error) {
      this.logger.error('Failed to fetch JWKS', error);
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Failed to fetch JWKS - cannot verify JWTs');
      }
    }
  }

  private jwkToPem(jwk: JWK): string {
    const { n, e } = jwk;
    const modulus = Buffer.from(n, 'base64url');
    const exponent = Buffer.from(e, 'base64url');
    const modulusHex = modulus.toString('hex');
    const exponentHex = exponent.toString('hex');
    const asn1Header =
      '30820122300d06092a864886f70d01010105000382010f003082010a0282010100';
    const asn1Footer = '0203' + ('000000' + exponentHex).slice(-6);
    const publicKeyHex = asn1Header + modulusHex + asn1Footer;
    const publicKeyDer = Buffer.from(publicKeyHex, 'hex');
    const publicKeyBase64 = publicKeyDer.toString('base64');
    return `-----BEGIN PUBLIC KEY-----\n${publicKeyBase64.match(/.{1,64}/g)?.join('\n')}\n-----END PUBLIC KEY-----`;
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
      if (
        process.env.NODE_ENV === 'development' &&
        !this.publicKey &&
        !this.useJwks
      ) {
        this.logger.warn('DEV MODE: Bypassing JWT verification');
        const decoded = jwt.decode(token);
        if (!decoded || typeof decoded === 'string' || !decoded.sub) {
          throw new Error('Invalid token structure');
        }
        request.user = decoded as JwtPayload;
        return true;
      }

      const decoded = jwt.verify(token, this.publicKey, {
        algorithms: ['RS256'],
        issuer: 'auth-service',
      });

      if (typeof decoded === 'string') {
        throw new Error('Invalid token payload');
      }

      request.user = decoded as JwtPayload;
      return true;
    } catch (error) {
      this.logger.error('JWT verification failed', error);
      throw new UnauthorizedException({
        error: {
          code: 'invalid_token',
          message: 'Invalid or expired token',
        },
      });
    }
  }
}
