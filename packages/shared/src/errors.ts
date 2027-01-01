/** Every code has a translation in the web app; a test enforces that. */
export const ERROR_CODES = [
  // generic
  'INTERNAL',
  'VALIDATION',
  'NOT_FOUND',
  'FORBIDDEN',
  'UNAUTHENTICATED',
  'RATE_LIMITED',
  'CONFLICT',
  'BAD_ORIGIN',
  'FEATURE_DISABLED',
  // accounts
  'INVALID_CREDENTIALS',
  'EMAIL_TAKEN',
  'TOKEN_INVALID',
  'EMAIL_UNAVAILABLE',
  'ACCOUNT_SUSPENDED',
  'ACCOUNT_REQUIRED',
  'OAUTH_FAILED',
  // rooms
  'ROOM_NOT_FOUND',
  'ROOM_FULL',
  'ROOM_LOCKED',
  'ROOM_CLOSED',
  'NOT_IN_ROOM',
  'KICKED',
  'HOST_ONLY',
  'GAME_RUNNING',
  'NO_GAME',
  'GAME_UNAVAILABLE',
  'NOT_ENOUGH_PLAYERS',
  'TOO_MANY_PLAYERS',
  'TEAMS_UNBALANCED',
  'PLAYERS_NOT_READY',
  'SEAT_LIMIT',
  // game actions
  'INVALID_ACTION',
  'STALE_ACTION',
  'DUPLICATE_ACTION',
  'NOT_YOUR_TURN',
  'ALREADY_SUBMITTED',
  'GAME_PAUSED',
  'GAME_OVER',
  'WRONG_PHASE',
  'ELIMINATED',
  'INVALID_TARGET',
  'TEXT_BLOCKED',
  'NOT_A_SEAT',
  'WORD_UNKNOWN',
  'WORD_USED',
  'CARD_DOES_NOT_FIT',
  'WORD_WRONG_LETTER',
  'WORD_TOO_SHORT',
  'LIMIT_REACHED',
  'NO_CONTENT',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status = 400,
    readonly params?: Record<string, string | number>,
  ) {
    super(code);
    this.name = 'AppError';
  }
}
