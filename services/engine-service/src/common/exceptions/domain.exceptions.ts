import { HttpException, HttpStatus } from '@nestjs/common';

export class MatchNotFoundException extends HttpException {
  constructor(matchId: string, traceId?: string) {
    super(
      {
        error: {
          code: 'match_not_found',
          message: `Match with ID ${matchId} not found`,
        },
        meta: { traceId },
      },
      HttpStatus.NOT_FOUND,
    );
  }
}

export class NotMatchParticipantException extends HttpException {
  constructor(matchId: string, userId: string, traceId?: string) {
    super(
      {
        error: {
          code: 'not_match_participant',
          message: `User ${userId} is not a participant in match ${matchId}`,
        },
        meta: { traceId },
      },
      HttpStatus.FORBIDDEN,
    );
  }
}

export class InvalidMatchStateException extends HttpException {
  constructor(matchId: string, currentState: string, traceId?: string) {
    super(
      {
        error: {
          code: 'invalid_match_state',
          message: `Match ${matchId} is in ${currentState} state and cannot perform this action`,
        },
        meta: { traceId },
      },
      HttpStatus.CONFLICT,
    );
  }
}

export class NotYourTurnException extends HttpException {
  constructor(matchId: string, traceId?: string) {
    super(
      {
        error: {
          code: 'not_your_turn',
          message: `It is not your turn in match ${matchId}`,
        },
        meta: { traceId },
      },
      HttpStatus.FORBIDDEN,
    );
  }
}

export class CardNotInPoolException extends HttpException {
  constructor(cardId: string, traceId?: string) {
    super(
      {
        error: {
          code: 'card_not_in_pool',
          message: `Card ${cardId} is not available in the draft pool`,
        },
        meta: { traceId },
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class CardAlreadyPickedException extends HttpException {
  constructor(cardId: string, traceId?: string) {
    super(
      {
        error: {
          code: 'card_already_picked',
          message: `Card ${cardId} has already been picked`,
        },
        meta: { traceId },
      },
      HttpStatus.CONFLICT,
    );
  }
}

export class IllegalPickException extends HttpException {
  constructor(reason: string, traceId?: string) {
    super(
      {
        error: {
          code: 'illegal_pick',
          message: `Pick is not legal: ${reason}`,
        },
        meta: { traceId },
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class CardNotInDeckException extends HttpException {
  constructor(cardId: string, traceId?: string) {
    super(
      {
        error: {
          code: 'card_not_in_deck',
          message: `Card ${cardId} is not in your deck`,
        },
        meta: { traceId },
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class CardAlreadyUsedException extends HttpException {
  constructor(cardId: string, traceId?: string) {
    super(
      {
        error: {
          code: 'card_already_used',
          message: `Card ${cardId} has already been used in this match`,
        },
        meta: { traceId },
      },
      HttpStatus.CONFLICT,
    );
  }
}

export class AlreadyPlayedThisTurnException extends HttpException {
  constructor(turnNo: number, traceId?: string) {
    super(
      {
        error: {
          code: 'already_played_this_turn',
          message: `You have already played a card for turn ${turnNo}`,
        },
        meta: { traceId },
      },
      HttpStatus.CONFLICT,
    );
  }
}

export class CardAlreadyPlayedException extends HttpException {
  constructor(matchId: string, cardId: string, traceId?: string) {
    super(
      {
        error: {
          code: 'card_already_played',
          message: `Card ${cardId} has already been played in match ${matchId}`,
        },
        meta: { traceId },
      },
      HttpStatus.CONFLICT,
    );
  }
}
