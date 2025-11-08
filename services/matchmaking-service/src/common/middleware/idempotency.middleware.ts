import {
  Injectable,
  NestMiddleware,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { validate as uuidValidate } from 'uuid';

interface CachedResponse {
  statusCode: number;
  body: unknown;
  headers: Record<string, string>;
  timestamp: number;
}

@Injectable()
export class IdempotencyMiddleware implements NestMiddleware {
  private readonly logger = new Logger(IdempotencyMiddleware.name);
  private readonly cache = new Map<string, CachedResponse>();
  private readonly TTL = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

  use(req: Request, res: Response, next: NextFunction): void {
    // Only apply to POST, PUT, PATCH, DELETE methods
    const mutatingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
    if (!mutatingMethods.includes(req.method)) {
      return next();
    }

    const idempotencyKey = req.headers['idempotency-key'] as string | undefined;

    // Require Idempotency-Key for mutating operations
    if (!idempotencyKey) {
      throw new BadRequestException({
        error: {
          code: 'idempotency_key_missing',
          message: 'Idempotency-Key header is required for this operation',
        },
        meta: {
          traceId: req.headers['x-correlation-id'],
        },
      });
    }

    // Validate Idempotency-Key is a valid UUID
    if (!uuidValidate(idempotencyKey)) {
      throw new BadRequestException({
        error: {
          code: 'invalid_idempotency_key',
          message: 'Idempotency-Key must be a valid UUID',
        },
        meta: {
          traceId: req.headers['x-correlation-id'],
        },
      });
    }

    // Check if we've seen this key before
    const cached = this.cache.get(idempotencyKey);
    if (cached) {
      const age = Date.now() - cached.timestamp;

      // If cached response is still valid (within TTL)
      if (age < this.TTL) {
        this.logger.log(
          `Returning cached response for idempotency key: ${idempotencyKey}`,
        );

        // Set cached headers
        Object.entries(cached.headers).forEach(([key, value]) => {
          res.setHeader(key, value);
        });

        // Return cached response and end the response
        res.status(cached.statusCode).json(cached.body);
        return;
      } else {
        // Expired, remove from cache
        this.cache.delete(idempotencyKey);
      }
    }

    // Intercept the response to cache it
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const originalJson = res.json.bind(res);
    res.json = (body: unknown) => {
      // Cache the response
      this.cache.set(idempotencyKey, {
        statusCode: res.statusCode,
        body,
        headers: {
          'content-type': res.getHeader('content-type') as string,
        },
        timestamp: Date.now(),
      });

      this.logger.debug(
        `Cached response for idempotency key: ${idempotencyKey}`,
      );

      // Call original json method
      // eslint-disable-next-line @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call
      return originalJson(body);
    };

    // Clean up old entries periodically (simple implementation)
    this.cleanupExpired();

    next();
  }

  /**
   * Remove expired entries from cache
   */
  private cleanupExpired(): void {
    const now = Date.now();
    for (const [key, value] of this.cache.entries()) {
      if (now - value.timestamp > this.TTL) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Clear all cached responses (useful for testing)
   */
  clearCache(): void {
    this.cache.clear();
  }
}
