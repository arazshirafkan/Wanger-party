import {
  AppError,
  containsBlockedText,
  type GameEvent,
  type GameResult,
  type GameSnapshot,
  type Locale,
  type SessionStatus,
  type Standing,
} from '@wanger/shared';
import { parseConfig } from './config.ts';
import { isTerminal, transition } from './lifecycle.ts';
import { Rng, type RngState } from './rng.ts';
import { SCREEN } from './types.ts';
import type { AnyGame, BaseState, ContentSource, EnginePlayer, GameContext, RoundRecord } from './types.ts';

export const STARTING_MS = 3000;
const ACTION_ID_MEMORY = 2000;
/** Consecutive timeouts without a single player action before a session is considered abandoned. */
export const MAX_IDLE_TIMEOUTS = 40;

/** Everything needed to rebuild a session after a restart. Contains secrets; never send to clients. */
export interface SerializedSession {
  sessionId: string;
  gameId: string;
  gameVersion: number;
  status: SessionStatus;
  statusBeforePause: SessionStatus | null;
  version: number;
  players: EnginePlayer[];
  locale: Locale;
  config: Record<string, unknown>;
  state: BaseState;
  rng: RngState;
  startsAt: number | null;
  remaining: number | null;
  idleTimeouts: number;
  seen: string[];
}

export interface RunnerOptions {
  sessionId: string;
  game: AnyGame;
  players: EnginePlayer[];
  locale: Locale;
  config: Record<string, unknown>;
  content: ContentSource;
  now: number;
  seed?: RngState;
}

export interface ActionOutcome {
  /** When set, only these increments need broadcasting. */
  events: GameEvent[];
  snapshot: boolean;
  newRounds: RoundRecord[];
}

/**
 * Wraps a pure game definition with the concerns all games share: lifecycle,
 * versioning, replay protection, timing, pause, and serialization. Nothing here
 * reads the clock or the network, which keeps every game testable.
 */
export class GameRunner {
  private constructor(
    private s: SerializedSession,
    readonly game: AnyGame,
    private content: ContentSource,
    private seen = new Set(s.seen),
  ) {}

  static create(o: RunnerOptions): GameRunner {
    const { game, players } = o;
    if (players.length < game.minPlayers) throw new AppError('NOT_ENOUGH_PLAYERS', 409, { min: game.minPlayers });
    if (players.length > game.maxPlayers) throw new AppError('TOO_MANY_PLAYERS', 409, { max: game.maxPlayers });
    const config = parseConfig(game.fields, o.config);
    const status = ['WAITING_FOR_PLAYERS', 'READY', 'STARTING'].reduce<SessionStatus>(
      (from, to) => transition(from, to as SessionStatus),
      'CREATED',
    );
    const startsAt = o.now + STARTING_MS;
    const rng = new Rng(o.seed ?? Rng.seed());
    const state = game.init(config, {
      now: startsAt,
      rng,
      content: o.content,
      locale: o.locale,
      players,
      emit: () => {},
    }) as BaseState;
    return new GameRunner(
      {
        sessionId: o.sessionId,
        gameId: game.id,
        gameVersion: game.version,
        status,
        statusBeforePause: null,
        version: 1,
        players,
        locale: o.locale,
        config,
        state,
        rng: rng.state,
        startsAt,
        remaining: null,
        idleTimeouts: 0,
        seen: [],
      },
      game,
      o.content,
    );
  }

  static restore(data: SerializedSession, game: AnyGame, content: ContentSource): GameRunner {
    if (data.gameId !== game.id || data.gameVersion !== game.version) throw new AppError('CONFLICT', 409);
    return new GameRunner(structuredClone(data), game, content);
  }

  serialize(): SerializedSession {
    return structuredClone({ ...this.s, seen: [...this.seen].slice(-200) });
  }
  get sessionId() {
    return this.s.sessionId;
  }
  get status() {
    return this.s.status;
  }
  get version() {
    return this.s.version;
  }
  get config() {
    return this.s.config;
  }
  get players(): readonly EnginePlayer[] {
    return this.s.players;
  }
  get isOver() {
    return isTerminal(this.s.status);
  }
  get history(): readonly RoundRecord[] {
    return this.s.state.history;
  }
  /** When `tick` next has work to do. */
  get nextWake(): number | null {
    if (this.isOver || this.s.status === 'PAUSED') return null;
    return this.s.status === 'STARTING' ? this.s.startsAt : this.s.state.deadline;
  }

  /** Validates and applies a player action. Throws without changing anything if it is refused. */
  act(
    input: { id: string; playerId: string; step: number; action: unknown; isHost: boolean },
    now: number,
  ): ActionOutcome {
    if (this.isOver) throw new AppError('GAME_OVER', 409);
    if (this.s.status === 'PAUSED') throw new AppError('GAME_PAUSED', 409);
    // Apply anything that is already due first, so late answers see the new phase.
    const rounds = this.tick(now)?.newRounds ?? [];
    if (this.isOver) throw new AppError('GAME_OVER', 409);
    if (this.s.status === 'STARTING') throw new AppError('WRONG_PHASE', 409);
    if (this.seen.has(input.id)) throw new AppError('DUPLICATE_ACTION', 409);
    if (!this.s.players.some((p) => p.id === input.playerId)) throw new AppError('NOT_A_SEAT', 403);
    if (!this.s.state.order.includes(input.playerId)) throw new AppError('ELIMINATED', 403);
    if (input.step !== this.s.state.step) throw new AppError('STALE_ACTION', 409);
    const parsed = this.game.action.safeParse(input.action);
    if (!parsed.success) throw new AppError('INVALID_ACTION', 400);
    if (hasBlockedText(parsed.data)) throw new AppError('TEXT_BLOCKED', 400);

    const events: GameEvent[] = [];
    const outcome = this.mutate(now, events, (draft, ctx) =>
      this.game.act(draft, parsed.data, this.s.config, { ...ctx, playerId: input.playerId, isHost: input.isHost }),
    );
    this.s.idleTimeouts = 0;
    this.seen.add(input.id);
    if (this.seen.size > ACTION_ID_MEMORY) this.seen.delete(this.seen.values().next().value!);
    return { events, snapshot: events.length === 0, newRounds: [...rounds, ...outcome] };
  }

  /** Advances time. Returns null when nothing was due. */
  tick(now: number): ActionOutcome | null {
    let changed = false;
    const newRounds: RoundRecord[] = [];
    if (this.s.status === 'STARTING' && this.s.startsAt !== null && now >= this.s.startsAt) {
      this.s.status = transition('STARTING', 'IN_PROGRESS');
      this.s.startsAt = null;
      this.s.version++;
      changed = true;
    }
    // Bounded: a correct game always moves its deadline forward.
    for (let i = 0; i < 50; i++) {
      const due = this.s.state.deadline;
      if (this.isOver || this.s.status === 'PAUSED' || this.s.status === 'STARTING' || due === null || now < due) break;
      changed = true;
      if (++this.s.idleTimeouts > MAX_IDLE_TIMEOUTS) {
        this.stop('EXPIRED');
        break;
      }
      newRounds.push(...this.mutate(now, [], (draft, ctx) => this.game.timeout(draft, this.s.config, ctx)));
    }
    return changed ? { events: [], snapshot: true, newRounds } : null;
  }

  /** Host moderation control: end the current phase now. */
  skip(now: number): ActionOutcome {
    this.requireLive();
    const newRounds = this.mutate(now, [], (draft, ctx) => this.game.timeout(draft, this.s.config, ctx));
    return { events: [], snapshot: true, newRounds };
  }
  pause(now: number): void {
    this.requireLive(true);
    const due = this.nextWake;
    this.s.remaining = due === null ? null : Math.max(0, due - now);
    this.s.statusBeforePause = this.s.status;
    this.s.status = transition(this.s.status, 'PAUSED');
    this.s.version++;
  }
  resume(now: number): void {
    if (this.s.status !== 'PAUSED') throw new AppError('CONFLICT', 409);
    const back = this.s.statusBeforePause ?? 'IN_PROGRESS';
    const due = this.s.remaining === null ? null : now + this.s.remaining;
    if (back === 'STARTING') {
      const shift = (due ?? now) - (this.s.startsAt ?? now);
      if (this.s.state.deadline !== null) this.s.state.deadline += shift;
      this.s.startsAt = due ?? now;
    } else this.s.state.deadline = due;
    this.s.status = transition('PAUSED', back);
    this.s.statusBeforePause = null;
    this.s.remaining = null;
    this.s.version++;
  }
  stop(status: 'CANCELLED' | 'EXPIRED'): void {
    if (this.isOver) return;
    this.s.status = transition(this.s.status, status);
    this.s.state.deadline = null;
    this.s.version++;
  }

  /** Permanently removes a player mid-game. Cancels when too few remain to continue. */
  leave(playerId: string, now: number): RoundRecord[] {
    if (this.isOver || !this.s.state.order.includes(playerId)) return [];
    const remaining = this.s.state.order.length - 1;
    if (remaining < 1 || (this.game.minPlayers > 1 && remaining < 2)) {
      this.s.state.order = this.s.state.order.filter((id) => id !== playerId);
      this.stop('CANCELLED');
      return [];
    }
    const pausedRemaining = this.s.remaining;
    const stepBefore = this.s.state.step;
    const rounds = this.mutate(now, [], (draft, ctx) => {
      draft.order = draft.order.filter((id) => id !== playerId);
      this.game.leave(draft, playerId, this.s.config, ctx);
    });
    if (this.s.status === 'PAUSED' && this.s.state.step === stepBefore) this.s.remaining = pausedRemaining;
    return rounds;
  }

  result(): GameResult | null {
    if (this.s.status !== 'COMPLETED') return null;
    const { state } = this.s;
    const ranked = (scores: Record<string, number>, kind: Standing['kind']): Standing[] =>
      Object.entries(scores)
        .sort((a, b) => b[1] - a[1])
        .map(([id, score], _, all) => ({ id, kind, score, rank: 1 + all.filter(([, x]) => x > score).length }));
    const standings = state.teamScores ? ranked(state.teamScores, 'team') : ranked(state.scores, 'player');
    const cooperative = this.game.competition === 'cooperative';
    let winners = state.winners;
    if (!winners) {
      const top = standings.filter((x) => x.rank === 1 && x.score > 0).map((x) => x.id);
      winners = state.teamScores ? this.s.players.filter((p) => top.includes(String(p.team))).map((p) => p.id) : top;
    }
    return { winners, outcome: state.outcome, standings, cooperative };
  }

  /** Redacted snapshot for the seats one connection controls. */
  snapshotFor(seats: readonly string[], now: number): GameSnapshot {
    const { state } = this.s;
    const hide = !this.isOver && this.game.hideScores?.(state);
    const starting = this.s.status === 'STARTING' || this.s.statusBeforePause === 'STARTING';
    return {
      sessionId: this.s.sessionId,
      gameId: this.s.gameId,
      status: this.s.status,
      version: this.s.version,
      step: state.step,
      phase: starting ? 'starting' : state.phase,
      round: state.round,
      totalRounds: state.totalRounds,
      now,
      deadline: this.nextWake,
      remaining: this.s.remaining,
      scores: hide ? {} : { ...state.scores },
      teamScores: hide ? null : state.teamScores && { ...state.teamScores },
      pending: this.isOver || starting ? [] : this.game.pending(state, this.s.config),
      players: this.s.players.map((p) => ({ id: p.id, team: p.team, active: state.order.includes(p.id) })),
      views: starting
        ? {}
        : Object.fromEntries(
            seats
              .filter((id) => id === SCREEN || this.s.players.some((p) => p.id === id))
              .map((id) => [id, structuredClone(this.game.view(state, id, this.s.config))]),
          ),
      result: this.result(),
    };
  }

  private requireLive(allowStarting = false) {
    if (this.isOver) throw new AppError('GAME_OVER', 409);
    if (this.s.status === 'PAUSED') throw new AppError('GAME_PAUSED', 409);
    if (this.s.status === 'STARTING' && !allowStarting) throw new AppError('WRONG_PHASE', 409);
  }

  /** Runs `fn` on a copy and commits only if it succeeds. */
  private mutate(now: number, events: GameEvent[], fn: (draft: BaseState, ctx: GameContext) => void): RoundRecord[] {
    const draft = structuredClone(this.s.state);
    const rng = new Rng(this.s.rng);
    fn(draft, {
      now,
      rng,
      content: this.content,
      locale: this.s.locale,
      players: this.s.players,
      emit: (e) => events.push(e),
    });
    const rounds = draft.history.slice(this.s.state.history.length);
    this.s.state = draft;
    this.s.rng = rng.state;
    this.s.version++;
    if (this.s.status === 'PAUSED') {
      // A player left while paused; keep the clock stopped.
      this.s.remaining = draft.deadline === null ? null : Math.max(0, draft.deadline - now);
      if (draft.finished) this.s.status = transition(this.s.status, 'COMPLETED');
    } else if (this.s.status !== 'STARTING') {
      const target = draft.finished
        ? 'COMPLETED'
        : this.game.roundEndPhases.includes(draft.phase)
          ? 'ROUND_COMPLETED'
          : 'IN_PROGRESS';
      this.s.status = transition(this.s.status, target);
    } else if (draft.finished) {
      this.s.status = transition(transition('STARTING', 'IN_PROGRESS'), 'COMPLETED');
    }
    return rounds;
  }
}

function hasBlockedText(value: unknown): boolean {
  if (typeof value === 'string') return containsBlockedText(value);
  if (Array.isArray(value)) return value.some(hasBlockedText);
  if (value && typeof value === 'object') return Object.values(value).some(hasBlockedText);
  return false;
}
