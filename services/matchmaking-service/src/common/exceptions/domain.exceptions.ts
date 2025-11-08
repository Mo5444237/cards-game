import {
  HttpException,
  HttpStatus,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';

/**
 * Base class for domain-specific exceptions with trace ID support
 */
export class DomainException extends HttpException {
  constructor(
    message: string,
    status: HttpStatus,
    public readonly code: string,
    public readonly traceId?: string,
  ) {
    super(
      {
        error: {
          code,
          message,
        },
        meta: {
          traceId,
        },
      },
      status,
    );
  }
}

/**
 * Thrown when user tries to perform an action on a lobby they're not part of
 */
export class NotInLobbyException extends ForbiddenException {
  constructor(lobbyId: string, traceId?: string) {
    super({
      error: {
        code: 'not_in_lobby',
        message: `You are not a participant in lobby ${lobbyId}`,
      },
      meta: { traceId },
    });
  }
}

/**
 * Thrown when a lobby is not found
 */
export class LobbyNotFoundException extends NotFoundException {
  constructor(lobbyId: string, traceId?: string) {
    super({
      error: {
        code: 'lobby_not_found',
        message: `Lobby ${lobbyId} not found`,
      },
      meta: { traceId },
    });
  }
}

/**
 * Thrown when trying to join a full lobby
 */
export class LobbyFullException extends ConflictException {
  constructor(lobbyId: string, traceId?: string) {
    super({
      error: {
        code: 'lobby_full',
        message: `Lobby ${lobbyId} is already full`,
      },
      meta: { traceId },
    });
  }
}

/**
 * Thrown when user is already in a lobby
 */
export class AlreadyInLobbyException extends ConflictException {
  constructor(currentLobbyId: string, traceId?: string) {
    super({
      error: {
        code: 'already_in_lobby',
        message: `You are already in lobby ${currentLobbyId}`,
      },
      meta: { traceId },
    });
  }
}

/**
 * Thrown when trying to start a match but lobby is not full
 */
export class LobbyNotFullException extends ConflictException {
  constructor(lobbyId: string, traceId?: string) {
    super({
      error: {
        code: 'lobby_not_full',
        message: `Cannot start match - lobby ${lobbyId} is not full`,
      },
      meta: { traceId },
    });
  }
}

/**
 * Thrown when non-owner tries to start match
 */
export class NotLobbyOwnerException extends ForbiddenException {
  constructor(lobbyId: string, traceId?: string) {
    super({
      error: {
        code: 'not_lobby_owner',
        message: `Only the owner can start lobby ${lobbyId}`,
      },
      meta: { traceId },
    });
  }
}

/**
 * Thrown when lobby is in invalid state for operation
 */
export class InvalidLobbyStateException extends ConflictException {
  constructor(lobbyId: string, currentState: string, traceId?: string) {
    super({
      error: {
        code: 'invalid_lobby_state',
        message: `Cannot perform this action - lobby ${lobbyId} is in state ${currentState}`,
      },
      meta: { traceId },
    });
  }
}

/**
 * Thrown when Idempotency-Key is missing on mutating operations
 */
export class IdempotencyKeyMissingException extends BadRequestException {
  constructor(traceId?: string) {
    super({
      error: {
        code: 'idempotency_key_missing',
        message: 'Idempotency-Key header is required for this operation',
      },
      meta: { traceId },
    });
  }
}

/**
 * Thrown when Engine Service is unavailable
 */
export class EngineServiceUnavailableException extends HttpException {
  constructor(message: string, traceId?: string) {
    super(
      {
        error: {
          code: 'engine_unavailable',
          message: `Game Engine Service is unavailable: ${message}`,
        },
        meta: { traceId },
      },
      HttpStatus.BAD_GATEWAY,
    );
  }
}
