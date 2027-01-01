import { randomUUID } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import {
  AppError,
  containsBlockedText,
  ROOM_LIMITS,
  type AudienceAge,
  type Avatar,
  type ClientMessage,
  type ErrorCode,
  type Locale,
  type PartyState,
  type RoomCommand,
  type RoomSnapshot,
  type ServerMessage,
  type SessionStatus,
} from '@wanger/shared';
import {
  fittedConfig,
  GameRunner,
  getGame,
  parseConfig,
  Rng,
  SCREEN,
  type ActionOutcome,
  type AnyGame,
  type ContentItem,
  type SerializedSession,
} from '@wanger/game-engine';
import { randomToken } from '../lib/crypto.ts';
import type { ContentService } from '../lib/content.ts';
import type { Metrics } from '../lib/metrics.ts';
import type { ErrorReporter } from '../lib/reporter.ts';
import { RoomContent } from './content.ts';
import type { ActionRow, RoomStore, StoredRoom, StoredSeat } from './store.ts';

/** What a room needs from a connection; the transport itself stays in socket.ts. */
export interface Connection {
  /** Null for a shared screen, which watches and never acts. */
  userId: string | null;
  send(message: ServerMessage): void;
  close(reason: 'kicked' | 'left' | 'expired'): void;
}
export interface Seat extends Omit<StoredSeat, 'avatar'> {
  avatar: Avatar;
  ready: boolean;
}
export interface RoomDeps {
  store: RoomStore;
  content: ContentService;
  metrics: Metrics;
  reporter: ErrorReporter;
  log: FastifyBaseLogger;
  onClosed(room: Room): void;
  onFinished(room: Room, runner: GameRunner): void;
}
export const HOST_GRACE_MS = 45_000;
export const EMPTY_ROOM_MS = 30 * 60_000;
const MAX_SCREENS = 4;
const REACTION_GAP_MS = 250;
const SNAPSHOT_DELAY_MS = 1000;
/** Placement points for the running total of a party night. */
const PARTY_POINTS = [5, 3, 2];

/**
 * One live room. Every method runs synchronously on a single event loop, which
 * is what makes simultaneous submissions safe: each is applied completely
 * before the next is looked at. Only persistence is asynchronous, and it is
 * queued in order.
 */
export class Room {
  readonly seats: Seat[] = [];
  runner: GameRunner | null = null;
  closed = false;
  emptySince: number | null = Date.now();
  private hostAwaySince: number | null = null;
  private connections = new Map<string, Set<Connection>>();
  private devices = new Map<string, string>();
  private timer: NodeJS.Timeout | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private flushTimer: NodeJS.Timeout | null = null;
  private pendingActions: ActionRow[] = [];
  private savedRounds = 0;
  private autoPaused = false;
  private content: RoomContent;
  private screens = new Set<Connection>();
  private reactedAt = new Map<string, number>();
  private readonly openedAt = Date.now();

  constructor(
    readonly data: StoredRoom,
    private deps: RoomDeps,
    private kicked = new Set<string>(),
  ) {
    this.content = new RoomContent(deps.content, data);
  }

  // ── Membership ────────────────────────────────────────────────────────────
  get code() {
    return this.data.code;
  }
  get isLive() {
    return this.runner !== null && !this.runner.isOver;
  }
  get game(): AnyGame | null {
    return this.data.gameId ? (getGame(this.data.gameId) ?? null) : null;
  }
  isMember(userId: string) {
    return this.seats.some((s) => s.userId === userId);
  }
  isConnected(userId: string) {
    return (this.connections.get(userId)?.size ?? 0) > 0;
  }
  get connectionCount() {
    return [...this.connections.values()].reduce((n, c) => n + c.size, 0);
  }
  userIds() {
    return [...new Set(this.seats.map((s) => s.userId))];
  }

  /** Throws when this user may not enter; returns quietly for existing members. */
  assertCanJoin(userId: string): void {
    if (this.closed) throw new AppError('ROOM_CLOSED', 410);
    if (this.kicked.has(userId)) throw new AppError('KICKED', 403);
    if (this.isMember(userId)) return;
    if (this.data.locked) throw new AppError('ROOM_LOCKED', 403);
    if (this.seats.length >= this.data.capacity) throw new AppError('ROOM_FULL', 409);
  }
  join(user: { id: string; displayName: string; avatar: string }, team: number | null = null): Promise<void> {
    this.assertCanJoin(user.id);
    if (this.isMember(user.id)) return Promise.resolve();
    const seat = this.makeSeat(user.id, user.displayName, user.avatar as Avatar, true);
    seat.team = team;
    seat.ready = user.id === this.data.hostUserId;
    this.seats.push(seat);
    this.broadcastRoom();
    return this.persist(() => this.deps.store.addSeat(this.data.id, seat));
  }
  private makeSeat(userId: string, name: string, avatar: Avatar, isPrimary: boolean): Seat {
    // Names must be tellable apart at the table.
    let unique = name;
    for (let n = 2; this.seats.some((s) => s.name === unique); n++) unique = `${name.slice(0, 21)} ${n}`;
    return {
      id: randomToken(9),
      userId,
      name: unique,
      avatar,
      team: null,
      isPrimary,
      joinedAt: new Date(),
      ready: !isPrimary,
    };
  }
  restoreSeats(rows: StoredSeat[]) {
    this.seats.push(
      ...rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        name: r.name,
        avatar: r.avatar as Avatar,
        team: r.team,
        isPrimary: r.isPrimary,
        joinedAt: r.joinedAt,
        ready: !r.isPrimary || r.userId === this.data.hostUserId,
      })),
    );
  }
  /** Resumes a saved game. Time spent offline is not charged to anyone. */
  restoreSession(saved: SerializedSession, savedAt: number) {
    const game = getGame(saved.gameId);
    if (!game) return;
    try {
      const runner = GameRunner.restore(saved, game, this.content);
      if (runner.status !== 'PAUSED' && !runner.isOver) runner.pause(savedAt);
      this.runner = runner;
      this.autoPaused = true;
      this.savedRounds = runner.history.length;
    } catch (err) {
      this.deps.log.warn({ err, room: this.data.id }, 'saved game could not be restored');
    }
  }

  /** Switches the host's own question packs. Takes effect from the next draw. */
  usePacks({ ids, items }: { ids: string[]; items: ContentItem[] }): void {
    this.content.own = items;
    if (ids.join() === this.data.packs.join()) return;
    this.data.packs = ids;
    this.saveRoom();
    this.broadcastRoom();
  }

  /** A shared screen takes no seat, does not keep the room open and sees only what everyone may see. */
  connectScreen(conn: Connection): void {
    if (this.closed) throw new AppError('ROOM_CLOSED', 410);
    if (this.data.locked) throw new AppError('ROOM_LOCKED', 403);
    if (this.screens.size >= MAX_SCREENS) throw new AppError('ROOM_FULL', 409);
    this.screens.add(conn);
    this.broadcastRoom();
    this.sendGame(conn);
  }
  connect(conn: Connection & { userId: string }): void {
    const set = this.connections.get(conn.userId) ?? new Set();
    this.connections.set(conn.userId, set.add(conn));
    this.emptySince = null;
    if (conn.userId === this.data.hostUserId) this.hostAwaySince = null;
    if (this.autoPaused && this.runner?.status === 'PAUSED') {
      this.runner.resume(Date.now());
      this.schedule();
    }
    this.autoPaused = false;
    this.broadcastRoom();
    this.broadcastGame();
  }
  disconnect(conn: Connection): void {
    if (conn.userId === null) {
      if (this.screens.delete(conn) && !this.closed) this.broadcastRoom();
      return;
    }
    const set = this.connections.get(conn.userId);
    if (!set?.delete(conn)) return;
    if (set.size) return;
    this.connections.delete(conn.userId);
    if (this.closed) return;
    if (conn.userId === this.data.hostUserId) this.hostAwaySince = Date.now();
    if (!this.connections.size) {
      this.emptySince = Date.now();
      // Nobody is watching, so nobody should lose time.
      if (this.isLive && this.runner!.status !== 'PAUSED') {
        this.runner!.pause(Date.now());
        this.autoPaused = true;
        this.schedule();
        this.saveSoon();
      }
    }
    this.broadcastRoom();
  }
  /** Periodic housekeeping, called by the manager. */
  sweep(now: number): void {
    if (this.hostAwaySince !== null && now - this.hostAwaySince >= HOST_GRACE_MS) {
      const heir = this.seats.find((s) => s.isPrimary && this.isConnected(s.userId));
      if (heir) this.setHost(heir.userId);
    }
    if (this.emptySince !== null && now - this.emptySince >= EMPTY_ROOM_MS) void this.close('expired');
  }
  private setHost(userId: string) {
    // Packs belong to the person, not to the room, so they leave with the host.
    if (this.data.hostUserId !== userId) {
      this.data.packs = [];
      this.content.own = [];
    }
    this.data.hostUserId = userId;
    this.hostAwaySince = this.isConnected(userId) ? null : Date.now();
    const seat = this.seats.find((s) => s.userId === userId && s.isPrimary);
    if (seat) seat.ready = true;
    this.saveRoom();
    this.broadcastRoom();
    this.broadcastGame();
  }
  private removeUser(userId: string, reason: 'kicked' | 'left') {
    const gone = this.seats.filter((s) => s.userId === userId);
    if (!gone.length) return;
    this.dropSeats(gone, reason === 'kicked');
    if (reason === 'kicked') this.kicked.add(userId);
    for (const c of this.connections.get(userId) ?? []) c.close(reason);
    this.connections.delete(userId);
    if (!this.seats.some((s) => s.isPrimary)) return void this.close('left');
    if (!this.connections.size) this.emptySince ??= Date.now();
    if (this.data.hostUserId === userId) {
      const heir =
        this.seats.find((s) => s.isPrimary && this.isConnected(s.userId)) ?? this.seats.find((s) => s.isPrimary)!;
      this.setHost(heir.userId);
    } else this.broadcastRoom();
  }
  evict(userId: string) {
    this.removeUser(userId, 'left');
  }
  private dropSeats(gone: Seat[], kicked: boolean) {
    for (const s of gone) {
      this.seats.splice(this.seats.indexOf(s), 1);
      if (this.isLive) this.runner!.leave(s.id, Date.now());
    }
    void this.persist(() =>
      this.deps.store.removeSeats(
        gone.map((s) => s.id),
        kicked,
      ),
    );
    if (this.runner) this.afterGameChange({ events: [], snapshot: true, newRounds: [] });
  }
  async close(reason: 'expired' | 'left'): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.isLive) {
      this.runner!.stop(reason === 'expired' ? 'EXPIRED' : 'CANCELLED');
      this.finish();
      this.deps.metrics.track('room_abandoned');
    }
    for (const c of this.everyConnection()) c.close(reason);
    this.connections.clear();
    this.screens.clear();
    this.deps.metrics.track('room_closed', '', ((this.emptySince ?? Date.now()) - this.openedAt) / 60_000);
    this.deps.onClosed(this);
    await this.persist(() => this.deps.store.close(this.data.id));
  }

  // ── Incoming messages ─────────────────────────────────────────────────────
  handle(conn: Connection, message: ClientMessage): void {
    switch (message.t) {
      case 'ping':
        return conn.send({ t: 'pong', at: message.at, now: Date.now() });
      case 'sync':
        conn.send({ t: 'room', room: this.snapshotFor(conn.userId) });
        return this.sendGame(conn);
      case 'act':
        if (conn.userId === null) throw new AppError('FORBIDDEN', 403);
        this.act(conn.userId, message);
        return conn.send({ t: 'ok', id: message.id });
      case 'cmd':
        if (conn.userId === null) throw new AppError('FORBIDDEN', 403);
        this.command(conn.userId, message.cmd);
        return conn.send({ t: 'ok', id: message.id });
    }
  }
  private act(userId: string, m: Extract<ClientMessage, { t: 'act' }>) {
    const seat = this.seats.find((s) => s.id === m.as);
    // The seat must belong to this account: this is what stops playing for others.
    if (!seat || seat.userId !== userId) throw new AppError('NOT_A_SEAT', 403);
    if (!this.runner) throw new AppError('NO_GAME', 409);
    const started = performance.now();
    const before = this.runner.version;
    try {
      const outcome = this.runner.act(
        { id: m.id, playerId: m.as, step: m.step, action: m.action, isHost: userId === this.data.hostUserId },
        Date.now(),
      );
      if (m.action.type !== 'stroke') {
        this.pendingActions.push({ actionId: m.id, seatId: m.as, type: m.action.type, step: m.step, at: new Date() });
      }
      this.afterGameChange(outcome);
    } catch (e) {
      // Time may have moved the game on even though this action was refused.
      if (this.runner.version !== before) this.afterGameChange({ events: [], snapshot: true, newRounds: [] });
      throw e;
    } finally {
      this.deps.metrics.latency(performance.now() - started);
    }
  }

  private command(userId: string, cmd: RoomCommand) {
    const isHost = userId === this.data.hostUserId;
    const seatOf = (id: string) => {
      const seat = this.seats.find((s) => s.id === id);
      if (!seat) throw new AppError('INVALID_TARGET');
      return seat;
    };
    const idle = () => {
      if (this.isLive) throw new AppError('GAME_RUNNING', 409);
    };
    const live = () => {
      if (!this.isLive) throw new AppError('NO_GAME', 409);
      return this.runner!;
    };
    if (!this.isMember(userId)) throw new AppError('NOT_IN_ROOM', 403);

    // Open to every member.
    switch (cmd.type) {
      case 'leave':
        return this.removeUser(userId, 'left');
      case 'ready':
        this.seats.find((s) => s.userId === userId && s.isPrimary)!.ready = cmd.ready || isHost;
        return this.broadcastRoom();
      case 'react': {
        // Only between games: during one, a reaction could pass on a secret.
        idle();
        const now = Date.now();
        if (now - (this.reactedAt.get(userId) ?? 0) < REACTION_GAP_MS) return;
        this.reactedAt.set(userId, now);
        const seat = this.seats.find((s) => s.userId === userId && s.isPrimary)!;
        return this.broadcast({ t: 'reaction', seat: seat.id, reaction: cmd.reaction });
      }
      case 'add-seat': {
        idle();
        if (containsBlockedText(cmd.name)) throw new AppError('TEXT_BLOCKED');
        if (this.seats.length >= this.data.capacity) throw new AppError('ROOM_FULL', 409);
        if (this.seats.filter((s) => s.userId === userId).length >= ROOM_LIMITS.maxSeatsPerDevice)
          throw new AppError('SEAT_LIMIT', 409);
        const seat = this.makeSeat(userId, cmd.name, cmd.avatar, false);
        this.seats.push(seat);
        void this.persist(() => this.deps.store.addSeat(this.data.id, seat));
        return this.broadcastRoom();
      }
      case 'remove-seat': {
        const seat = seatOf(cmd.playerId);
        if (seat.userId !== userId) throw new AppError('FORBIDDEN', 403);
        if (seat.isPrimary) throw new AppError('INVALID_TARGET');
        this.dropSeats([seat], false);
        return this.broadcastRoom();
      }
      case 'set-team': {
        idle();
        const seat = seatOf(cmd.playerId);
        if (!isHost && seat.userId !== userId) throw new AppError('FORBIDDEN', 403);
        if (this.data.tournamentMatch) throw new AppError('FORBIDDEN', 403);
        seat.team = cmd.team;
        void this.persist(() => this.deps.store.setTeams([{ id: seat.id, team: seat.team }]));
        return this.broadcastRoom();
      }
    }

    // Everything below changes the room for everyone.
    if (!isHost) throw new AppError('HOST_ONLY', 403);
    switch (cmd.type) {
      case 'kick': {
        const seat = seatOf(cmd.playerId);
        if (seat.userId === userId) throw new AppError('INVALID_TARGET');
        return this.removeUser(seat.userId, 'kicked');
      }
      case 'transfer-host': {
        const seat = seatOf(cmd.playerId);
        if (!seat.isPrimary || !this.isConnected(seat.userId)) throw new AppError('INVALID_TARGET');
        return this.setHost(seat.userId);
      }
      case 'settings':
        if (cmd.name !== undefined && containsBlockedText(cmd.name)) throw new AppError('TEXT_BLOCKED');
        if (cmd.capacity !== undefined && cmd.capacity < this.seats.length) throw new AppError('ROOM_FULL', 409);
        if (cmd.visibility === 'public' && !this.deps.content.flag('public-rooms'))
          throw new AppError('FEATURE_DISABLED', 403);
        if (cmd.locale !== undefined) idle();
        for (const k of ['name', 'visibility', 'locked', 'capacity', 'locale', 'audienceAge'] as const) {
          if (cmd[k] !== undefined) Object.assign(this.data, { [k]: cmd[k] });
        }
        this.saveRoom();
        return this.broadcastRoom();
      case 'select-game':
        idle();
        if (this.data.tournamentMatch || (this.data.party && !this.data.party.finished))
          throw new AppError('FORBIDDEN', 403);
        this.selectGame(cmd.gameId, {});
        return this.toLobby();
      case 'configure': {
        idle();
        if (!this.game) throw new AppError('NO_GAME', 409);
        const config = parseConfig(this.game.fields, cmd.config) as Record<string, unknown>;
        if (
          Object.values(config).some(
            (v) => Array.isArray(v) && v.some((x) => typeof x === 'string' && containsBlockedText(x)),
          )
        ) {
          throw new AppError('TEXT_BLOCKED');
        }
        this.data.config = config;
        this.saveRoom();
        return this.broadcastRoom();
      }
      case 'shuffle-teams':
        idle();
        if (this.data.tournamentMatch) throw new AppError('FORBIDDEN', 403);
        this.shuffleTeams(cmd.count);
        return this.broadcastRoom();
      case 'start':
        idle();
        return this.start();
      case 'rematch':
        idle();
        if (this.data.party) throw new AppError('CONFLICT', 409);
        for (const s of this.seats) s.ready ||= this.isConnected(s.userId);
        return this.start();
      case 'lobby':
        idle();
        return this.toLobby();
      case 'pause':
        live().pause(Date.now());
        this.autoPaused = false;
        return this.afterGameChange({ events: [], snapshot: true, newRounds: [] });
      case 'resume':
        live().resume(Date.now());
        return this.afterGameChange({ events: [], snapshot: true, newRounds: [] });
      case 'skip':
        return this.afterGameChange(live().skip(Date.now()));
      case 'end':
        live().stop('CANCELLED');
        return this.afterGameChange({ events: [], snapshot: true, newRounds: [] });
      case 'party-start': {
        idle();
        if (this.data.tournamentMatch) throw new AppError('FORBIDDEN', 403);
        if (!this.deps.content.flag('party-night')) throw new AppError('FEATURE_DISABLED', 403);
        if (cmd.games.some((g) => !this.deps.content.isPublished(g.gameId)))
          throw new AppError('GAME_UNAVAILABLE', 409);
        this.data.party = { games: cmd.games, index: 0, totals: {}, startedAt: Date.now(), finished: false, recap: [] };
        this.deps.metrics.track('party_started');
        return this.loadPartyGame();
      }
      case 'party-next': {
        idle();
        const { party } = this.data;
        if (!party || party.finished) throw new AppError('NO_GAME', 409);
        if (party.index + 1 >= party.games.length) party.finished = true;
        else party.index++;
        if (party.finished) return this.toLobby();
        return this.loadPartyGame();
      }
      case 'party-end':
        idle();
        this.data.party = null;
        return this.toLobby();
      case 'disconnect-screens':
        for (const c of [...this.screens]) c.close('kicked');
        this.screens.clear();
        return this.broadcastRoom();
    }
  }

  private selectGame(gameId: string, config: Record<string, unknown>) {
    const game = getGame(gameId);
    if (!game || !this.deps.content.isPublished(gameId)) throw new AppError('GAME_UNAVAILABLE', 409);
    this.data.gameId = gameId;
    this.data.config = parseConfig(game.fields, config) as Record<string, unknown>;
  }
  private loadPartyGame() {
    const party = this.data.party!;
    const next = party.games[party.index]!;
    const game = getGame(next.gameId);
    this.selectGame(next.gameId, game ? fittedConfig(game, next.minutes, this.seats.length) : {});
    this.toLobby();
  }
  private toLobby() {
    this.runner = null;
    for (const s of this.seats) s.ready = !s.isPrimary || s.userId === this.data.hostUserId;
    this.saveRoom();
    this.broadcastRoom();
    this.broadcastGame();
  }
  private shuffleTeams(count: number) {
    new Rng(Rng.seed()).shuffle(this.seats).forEach((s, i) => (s.team = i % count));
    const teams = this.seats.map(({ id, team }) => ({ id, team }));
    void this.persist(() => this.deps.store.setTeams(teams));
  }

  // ── Game ──────────────────────────────────────────────────────────────────
  private start() {
    const { game } = this;
    if (!game) throw new AppError('NO_GAME', 409);
    if (!this.deps.content.isPublished(game.id)) throw new AppError('GAME_UNAVAILABLE', 409);
    // Someone who wandered off without readying up is left out instead of blocking everyone.
    const playing = this.seats.filter((s) => s.ready || this.isConnected(s.userId));
    if (playing.some((s) => !s.ready)) throw new AppError('PLAYERS_NOT_READY', 409);
    if (playing.length < game.minPlayers) throw new AppError('NOT_ENOUGH_PLAYERS', 409, { min: game.minPlayers });
    if (playing.length > game.maxPlayers) throw new AppError('TOO_MANY_PLAYERS', 409, { max: game.maxPlayers });
    const wantsTeams = game.teams === 'required' || (game.teams === 'optional' && this.data.config.teamPlay === true);
    if (wantsTeams) {
      if (playing.every((s) => s.team === null)) this.shuffleTeams(2);
      const sizes = Map.groupBy(playing, (s) => s.team);
      if (sizes.has(null) || sizes.size < 2 || [...sizes.values()].some((m) => m.length < 2))
        throw new AppError('TEAMS_UNBALANCED', 409);
    }
    const runner = GameRunner.create({
      sessionId: randomUUID(),
      game,
      locale: this.data.locale,
      config: this.data.config,
      content: this.content,
      now: Date.now(),
      players: playing.map((s) => ({ id: s.id, name: s.name, team: wantsTeams ? s.team : null })),
    });
    this.runner = runner;
    this.savedRounds = 0;
    this.pendingActions = [];
    this.data.activeSessionId = runner.sessionId;
    this.deps.metrics.track('game_started', game.id);
    void this.persist(() => this.deps.store.startSession(this.data.id, runner));
    this.saveUsedContent();
    this.schedule();
    this.broadcastRoom();
    this.broadcastGame();
  }
  private afterGameChange(outcome: ActionOutcome) {
    if (!this.runner) return;
    this.schedule();
    if (this.runner.isOver) this.finish();
    else this.saveSoon();
    if (outcome.snapshot) this.broadcastGame();
    else for (const event of outcome.events) this.broadcast({ t: 'event', event });
  }
  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const due = this.runner?.nextWake;
    if (due == null || this.closed) return;
    this.timer = setTimeout(
      () => {
        try {
          const outcome = this.runner?.tick(Date.now());
          if (outcome) this.afterGameChange(outcome);
          else this.schedule();
        } catch (err) {
          // A faulty rule must not take the server down with it.
          this.deps.reporter.capture('game', err, this.data.gameId ?? '');
          this.deps.metrics.track('game_error', this.data.gameId ?? '');
          this.runner?.stop('CANCELLED');
          this.finish();
          this.broadcastGame();
        }
      },
      Math.max(0, due - Date.now()),
    );
  }
  private finish() {
    const runner = this.runner!;
    if (this.data.activeSessionId !== runner.sessionId) return;
    this.data.activeSessionId = null;
    const result = runner.result();
    const { party } = this.data;
    if (party && !party.finished && result) {
      for (const p of runner.players) {
        const rank = result.standings.find((x) => x.id === (x.kind === 'team' ? String(p.team) : p.id))?.rank ?? 99;
        const points = result.winners.includes(p.id)
          ? (PARTY_POINTS[0] ?? 0)
          : (PARTY_POINTS[Math.max(1, rank - 1)] ?? 1);
        party.totals[p.id] = (party.totals[p.id] ?? 0) + points;
      }
      party.recap.push({ gameId: runner.game.id, winners: result.winners });
      this.saveRoom();
    }
    this.deps.metrics.track(result ? 'game_completed' : 'game_stopped', runner.game.id);
    const owners = new Map(this.seats.map((s) => [s.id, { userId: s.userId, isPrimary: s.isPrimary }]));
    const save = this.takeUnsaved();
    void this.persist(async () => {
      await this.deps.store.snapshot(save.data, save.actions, save.rounds);
      await this.deps.store.finishSession(this.data.id, runner, owners, Boolean(party));
      if (result) this.deps.onFinished(this, runner);
    });
    this.saveUsedContent();
    this.broadcastRoom();
  }

  // ── Persistence ───────────────────────────────────────────────────────────
  private persist(job: () => Promise<unknown>): Promise<void> {
    const run = this.queue.then(job);
    this.queue = run.catch((err: unknown) => {
      this.deps.log.error({ err, room: this.data.id }, 'room persistence failed');
      this.deps.metrics.track('persistence_error');
    });
    return run.then(
      () => undefined,
      () => undefined,
    );
  }
  private saveRoom() {
    const copy = structuredClone(this.data);
    void this.persist(() => this.deps.store.save(copy));
  }
  private saveSoon() {
    this.flushTimer ??= setTimeout(() => void this.flush(), SNAPSHOT_DELAY_MS);
  }
  private saveUsedContent() {
    if (!this.content.dirty) return;
    this.content.dirty = false;
    this.saveRoom();
  }
  private takeUnsaved() {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    const { history } = this.runner!;
    const rounds = history
      .slice(this.savedRounds)
      .map((record, i) => ({ position: this.savedRounds + i, record: structuredClone(record) }));
    this.savedRounds = history.length;
    return { data: this.runner!.serialize(), actions: this.pendingActions.splice(0), rounds };
  }
  /** Writes outstanding state and waits for the queue. Used on a timer and at shutdown. */
  async flush(): Promise<void> {
    this.saveUsedContent();
    if (this.isLive) {
      const { data, actions, rounds } = this.takeUnsaved();
      void this.persist(() => this.deps.store.snapshot(data, actions, rounds));
    }
    await this.queue;
  }
  dispose() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.flushTimer) clearTimeout(this.flushTimer);
  }

  // ── Outgoing ──────────────────────────────────────────────────────────────
  get status(): SessionStatus {
    if (this.runner) return this.runner.status;
    if (!this.game) return 'CREATED';
    const ready = this.seats.filter((s) => s.ready).length;
    return ready >= this.game.minPlayers && this.seats.every((s) => s.ready || !this.isConnected(s.userId))
      ? 'READY'
      : 'WAITING_FOR_PLAYERS';
  }
  snapshotFor(userId: string | null): RoomSnapshot {
    const d = this.data;
    return {
      code: d.code,
      name: d.name,
      visibility: d.visibility,
      locked: d.locked,
      capacity: d.capacity,
      locale: d.locale,
      status: this.status,
      gameId: d.gameId,
      categoryId: this.game?.categoryId ?? null,
      config: d.config,
      party: d.party,
      tournamentMatchId: d.tournamentMatch,
      audienceAge: d.audienceAge,
      packs: d.packs,
      screens: this.screens.size,
      seats: this.seats.map((s) => ({
        id: s.id,
        deviceId: this.deviceId(s.userId),
        name: s.name,
        avatar: s.avatar,
        team: s.team,
        ready: s.ready,
        connected: this.isConnected(s.userId),
        isHost: s.isPrimary && s.userId === d.hostUserId,
        isPrimary: s.isPrimary,
      })),
      mySeats: this.seats.filter((s) => s.userId === userId).map((s) => s.id),
    };
  }
  /** Account ids never leave the server; clients only see a per-room alias. */
  private deviceId(userId: string) {
    let alias = this.devices.get(userId);
    if (!alias) this.devices.set(userId, (alias = randomToken(6)));
    return alias;
  }
  userOfSeat(seatId: string) {
    return this.seats.find((s) => s.id === seatId)?.userId ?? null;
  }

  private *everyConnection() {
    for (const set of this.connections.values()) yield* [...set];
    yield* [...this.screens];
  }
  private broadcast(message: ServerMessage) {
    for (const c of this.everyConnection()) c.send(message);
  }
  private broadcastRoom() {
    for (const [userId, set] of this.connections) {
      const room = this.snapshotFor(userId);
      for (const c of set) c.send({ t: 'room', room });
    }
    if (this.screens.size) {
      const room = this.snapshotFor(null);
      for (const c of this.screens) c.send({ t: 'room', room });
    }
  }
  private broadcastGame() {
    for (const c of this.everyConnection()) this.sendGame(c);
  }
  private sendGame(conn: Connection) {
    const seats = conn.userId === null ? [SCREEN] : this.seats.filter((s) => s.userId === conn.userId).map((s) => s.id);
    conn.send({ t: 'game', game: this.runner?.snapshotFor(seats, Date.now()) ?? null });
  }
}

export const errorCode = (e: unknown): ErrorCode => (e instanceof AppError ? e.code : 'INTERNAL');
export type NewRoom = {
  name: string;
  visibility: 'private' | 'public';
  capacity: number;
  locale: Locale;
  gameId?: string;
  party?: PartyState;
  tournamentMatch?: string;
  audienceAge?: AudienceAge;
};
