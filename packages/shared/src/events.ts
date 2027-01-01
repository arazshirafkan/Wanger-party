import { z } from 'zod';
import { avatarSchema, displayNameSchema, localeSchema, text } from './schemas.ts';
import type { ErrorCode } from './errors.ts';
import {
  AUDIENCE_AGES,
  REACTIONS,
  type Reaction,
  type AudienceAge,
  type Avatar,
  type CategoryId,
  type Locale,
} from './constants.ts';

const id = z.string().min(1).max(64);
const gameConfig = z.record(z.string().max(40), z.unknown());

export const roomCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready'), ready: z.boolean() }),
  z.object({ type: z.literal('select-game'), gameId: id }),
  z.object({ type: z.literal('configure'), config: gameConfig }),
  z.object({
    type: z.literal('settings'),
    name: text(40, 0).optional(),
    visibility: z.enum(['private', 'public']).optional(),
    locked: z.boolean().optional(),
    capacity: z.number().int().min(2).max(20).optional(),
    locale: localeSchema.optional(),
    audienceAge: z.literal(AUDIENCE_AGES).optional(),
  }),
  z.object({ type: z.literal('add-seat'), name: displayNameSchema, avatar: avatarSchema }),
  z.object({ type: z.literal('remove-seat'), playerId: id }),
  z.object({ type: z.literal('kick'), playerId: id }),
  z.object({ type: z.literal('transfer-host'), playerId: id }),
  z.object({ type: z.literal('set-team'), playerId: id, team: z.number().int().min(0).max(3).nullable() }),
  z.object({ type: z.literal('shuffle-teams'), count: z.number().int().min(2).max(4) }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('pause') }),
  z.object({ type: z.literal('resume') }),
  z.object({ type: z.literal('skip') }),
  z.object({ type: z.literal('end') }),
  z.object({ type: z.literal('rematch') }),
  z.object({ type: z.literal('lobby') }),
  z.object({ type: z.literal('leave') }),
  z.object({
    type: z.literal('party-start'),
    games: z
      .array(z.object({ gameId: id, minutes: z.number().int().min(1).max(120) }))
      .min(1)
      .max(10),
  }),
  z.object({ type: z.literal('party-next') }),
  z.object({ type: z.literal('party-end') }),
  z.object({ type: z.literal('disconnect-screens') }),
  z.object({ type: z.literal('react'), reaction: z.enum(Object.keys(REACTIONS) as [Reaction, ...Reaction[]]) }),
]);
export type RoomCommand = z.infer<typeof roomCommandSchema>;

export const clientMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('ping'), at: z.number() }),
  z.object({ t: z.literal('sync') }),
  z.object({ t: z.literal('cmd'), id, cmd: roomCommandSchema }),
  z.object({
    t: z.literal('act'),
    /** Unique per action; the server refuses an id it has already processed. */
    id,
    /** Seat performing the action. Must be controlled by this connection's user. */
    as: id,
    /** Phase counter the player was looking at; stale actions are refused. */
    step: z.number().int().nonnegative(),
    action: z.looseObject({ type: z.string().max(40) }),
  }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

export const SESSION_STATUSES = [
  'CREATED',
  'WAITING_FOR_PLAYERS',
  'READY',
  'STARTING',
  'IN_PROGRESS',
  'PAUSED',
  'ROUND_COMPLETED',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export interface RoomSeat {
  id: string;
  /** Opaque id shared by all seats on one device. It is not the account id. */
  deviceId: string;
  name: string;
  avatar: Avatar;
  team: number | null;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
  isPrimary: boolean;
}

export interface PartyState {
  games: { gameId: string; minutes: number }[];
  index: number;
  totals: Record<string, number>;
  startedAt: number;
  finished: boolean;
  recap: { gameId: string; winners: string[] }[];
}

export interface RoomSnapshot {
  code: string;
  name: string;
  visibility: 'private' | 'public';
  locked: boolean;
  capacity: number;
  locale: Locale;
  status: SessionStatus;
  gameId: string | null;
  categoryId: CategoryId | null;
  config: Record<string, unknown>;
  seats: RoomSeat[];
  party: PartyState | null;
  tournamentMatchId: string | null;
  audienceAge: AudienceAge;
  /** Ids of the host's own question packs in use. */
  packs: string[];
  /** Shared screens, such as a television, showing this room. */
  screens: number;
  /** Seats belonging to the recipient. */
  mySeats: string[];
}

export interface Standing {
  id: string;
  kind: 'player' | 'team';
  score: number;
  rank: number;
}
export interface GameResult {
  winners: string[];
  /** Machine-readable outcome, e.g. "town", "mafia", or a mission ending. */
  outcome: string | null;
  standings: Standing[];
  cooperative: boolean;
}

export interface GameSnapshot {
  sessionId: string;
  gameId: string;
  status: SessionStatus;
  version: number;
  step: number;
  phase: string;
  round: number;
  totalRounds: number;
  /** Server clock. Clients only use these to draw a countdown. */
  now: number;
  deadline: number | null;
  remaining: number | null;
  scores: Record<string, number>;
  teamScores: Record<string, number> | null;
  /** Seats the game is waiting for. Never reveals hidden information. */
  pending: string[];
  players: { id: string; team: number | null; active: boolean }[];
  /** One redacted view per seat controlled by the recipient. */
  views: Record<string, unknown>;
  result: GameResult | null;
}

export type ServerMessage =
  | { t: 'pong'; at: number; now: number }
  | { t: 'ok'; id: string }
  | { t: 'err'; id: string | null; code: ErrorCode; params?: Record<string, string | number> }
  | { t: 'room'; room: RoomSnapshot }
  | { t: 'game'; game: GameSnapshot | null }
  | { t: 'event'; event: GameEvent }
  | { t: 'reaction'; seat: string; reaction: Reaction }
  | { t: 'closed'; reason: 'kicked' | 'left' | 'expired' };

/** Small incremental updates that do not warrant a full snapshot. */
export type GameEvent =
  | { kind: 'stroke'; stroke: Stroke }
  | { kind: 'undo' }
  | { kind: 'clear' }
  | { kind: 'guess'; playerId: string; text: string };

/** Points are a flat x,y list in a 0–1000 coordinate space. */
export interface Stroke {
  id: string;
  color: number;
  size: number;
  points: number[];
}
