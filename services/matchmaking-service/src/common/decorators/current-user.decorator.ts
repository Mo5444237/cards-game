import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { JwtPayload } from '../types/jwt.types';

interface RequestWithUser {
  user?: JwtPayload;
}

export const CurrentUserId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    if (!user || !user.sub) {
      throw new Error('User ID not found in request. Is JWT guard applied?');
    }

    return user.sub; // 'sub' is the standard JWT claim for user ID
  },
);

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): JwtPayload => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    if (!user) {
      throw new Error('User not found in request. Is JWT guard applied?');
    }

    return user;
  },
);
