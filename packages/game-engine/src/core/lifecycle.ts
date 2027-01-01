import { AppError, type SessionStatus } from '@wanger/shared';

const T: Record<SessionStatus, readonly SessionStatus[]> = {
  CREATED: ['WAITING_FOR_PLAYERS', 'CANCELLED', 'EXPIRED'],
  WAITING_FOR_PLAYERS: ['READY', 'CANCELLED', 'EXPIRED'],
  READY: ['WAITING_FOR_PLAYERS', 'STARTING', 'CANCELLED', 'EXPIRED'],
  STARTING: ['IN_PROGRESS', 'PAUSED', 'CANCELLED', 'EXPIRED'],
  IN_PROGRESS: ['PAUSED', 'ROUND_COMPLETED', 'COMPLETED', 'CANCELLED', 'EXPIRED'],
  PAUSED: ['STARTING', 'IN_PROGRESS', 'ROUND_COMPLETED', 'CANCELLED', 'EXPIRED', 'COMPLETED'],
  ROUND_COMPLETED: ['IN_PROGRESS', 'PAUSED', 'COMPLETED', 'CANCELLED', 'EXPIRED'],
  COMPLETED: [],
  CANCELLED: [],
  EXPIRED: [],
};

export const canTransition = (from: SessionStatus, to: SessionStatus): boolean => T[from].includes(to);
export const isTerminal = (s: SessionStatus): boolean => T[s].length === 0;
export function transition(from: SessionStatus, to: SessionStatus): SessionStatus {
  if (from === to) return to;
  if (!canTransition(from, to)) throw new AppError('CONFLICT', 409, { from, to });
  return to;
}
