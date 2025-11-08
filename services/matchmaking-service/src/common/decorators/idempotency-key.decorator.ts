import { createParamDecorator, ExecutionContext } from '@nestjs/common';

interface RequestWithHeaders {
  headers: {
    'idempotency-key'?: string;
    [key: string]: string | string[] | undefined;
  };
}

export const IdempotencyKey = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string | undefined => {
    const request = ctx.switchToHttp().getRequest<RequestWithHeaders>();
    const key = request.headers['idempotency-key'];
    return typeof key === 'string' ? key : undefined;
  },
);
