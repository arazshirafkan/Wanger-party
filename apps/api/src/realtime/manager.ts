import type { FastifyBaseLogger } from 'fastify';
import { AppError, type AudienceAge } from '@wanger/shared';
import type { Db } from '@wanger/database';
import { defaultConfig, getGame, type GameRunner } from '@wanger/game-engine';
import { isUniqueViolation } from '../modules/auth.ts';
import { randomCode } from '../lib/crypto.ts';
import type { ContentService } from '../lib/content.ts';
import { Limiter } from '../lib/limiter.ts';
import type { Metrics } from '../lib/metrics.ts';
import type { ErrorReporter } from '../lib/reporter.ts';
import { Room, type NewRoom, type RoomDeps } from './room.ts';
import { RoomStore } from './store.ts';

const MAX_ROOMS_PER_USER = 5;

/** Owns every live room in this process and brings saved ones back on demand. */
export class RoomManager {
  private rooms = new Map<string, Room>();
  private loading = new Map<string, Promise<Room | null>>();
  private deps: RoomDeps;
  private sweeper: NodeJS.Timeout;
  /** Wrong codes are counted per visitor, which makes guessing 30^6 codes hopeless. */
  private misses = new Limiter(12, 10 * 60_000);
  /** Called after a finished game is saved. Set by the tournament module. */
  onFinished: (room: Room, runner: GameRunner) => void = () => {};

  constructor(
    db: Db,
    private content: ContentService,
    private metrics: Metrics,
    log: FastifyBaseLogger,
    reporter: ErrorReporter,
    private maxRooms: number,
  ) {
    this.deps = {
      store: new RoomStore(db),
      content,
      metrics,
      reporter,
      log,
      onClosed: (room) => this.rooms.delete(room.code),
      onFinished: (room, runner) => this.onFinished(room, runner),
    };
    this.sweeper = setInterval(() => this.sweep(Date.now()), 5000);
    this.sweeper.unref();
  }
  sweep(now: number) {
    for (const room of [...this.rooms.values()]) room.sweep(now);
  }

  async create(
    user: { id: string; displayName: string; avatar: string },
    input: NewRoom,
    opts: { join?: boolean } = {},
  ): Promise<Room> {
    if (this.rooms.size >= this.maxRooms) throw new AppError('RATE_LIMITED', 503);
    if (input.visibility === 'public' && !this.content.flag('public-rooms'))
      throw new AppError('FEATURE_DISABLED', 403);
    const owned = [...this.rooms.values()].filter((r) => r.data.hostUserId === user.id);
    // Make space by closing the host's own empty rooms before refusing.
    for (const r of owned
      .filter((x) => x.connectionCount === 0)
      .slice(0, Math.max(0, owned.length - MAX_ROOMS_PER_USER + 1)))
      await r.close('left');
    if (owned.filter((r) => !r.closed).length >= MAX_ROOMS_PER_USER) throw new AppError('LIMIT_REACHED', 409);

    const game = input.gameId ? getGame(input.gameId) : undefined;
    if (input.gameId && (!game || !this.content.isPublished(input.gameId))) throw new AppError('GAME_UNAVAILABLE', 409);
    const base = {
      name: input.name,
      hostUserId: user.id,
      visibility: input.visibility,
      locked: false,
      capacity: input.capacity,
      locale: input.locale,
      gameId: game?.id ?? null,
      config: game ? (defaultConfig(game.fields) as Record<string, unknown>) : {},
      party: input.party ?? null,
      tournamentMatch: input.tournamentMatch ?? null,
      audienceAge: input.audienceAge ?? (10 as const),
      packs: [],
      usedContent: [],
    };
    for (let attempt = 0; ; attempt++) {
      const code = randomCode();
      try {
        const id = await this.deps.store.create({ ...base, code });
        const room = new Room({ ...base, id, code, activeSessionId: null }, this.deps);
        this.rooms.set(code, room);
        if (opts.join !== false) await room.join(user);
        this.metrics.track('room_created', input.visibility);
        return room;
      } catch (e) {
        if (!isUniqueViolation(e) || attempt >= 4) throw e;
      }
    }
  }

  async find(code: string): Promise<Room | null> {
    const live = this.rooms.get(code);
    if (live) return live;
    // Concurrent requests must share one load, or two copies of a room could exist.
    let pending = this.loading.get(code);
    if (!pending) {
      pending = this.load(code).finally(() => this.loading.delete(code));
      this.loading.set(code, pending);
    }
    return pending;
  }
  private async load(code: string): Promise<Room | null> {
    const saved = await this.deps.store.load(code);
    if (!saved || !saved.seats.length) return null;
    const { room: r } = saved;
    const host =
      r.hostUserId && saved.seats.some((s) => s.userId === r.hostUserId)
        ? r.hostUserId
        : saved.seats.find((s) => s.isPrimary)?.userId;
    if (!host) return null;
    const room = new Room(
      {
        id: r.id,
        code: r.code,
        name: r.name,
        hostUserId: host,
        visibility: r.visibility as 'private' | 'public',
        locked: r.locked,
        capacity: r.capacity,
        locale: r.locale,
        gameId: r.gameId,
        config: r.config,
        party: r.party,
        tournamentMatch: r.tournamentMatch,
        audienceAge: r.audienceAge as AudienceAge,
        packs: r.packs,
        usedContent: r.usedContent,
        activeSessionId: r.activeSessionId,
      },
      this.deps,
      saved.kicked,
    );
    if (r.packs.length) room.usePacks(await this.deps.store.loadPacks(r.packs));
    room.restoreSeats(saved.seats);
    if (saved.snapshot) room.restoreSession(saved.snapshot.data, saved.snapshot.updatedAt.getTime());
    this.rooms.set(code, room);
    return room;
  }
  /** For codes typed by a visitor. `keys` identify the visitor for the limit on wrong guesses. */
  async lookup(code: string, keys: string[]): Promise<Room> {
    if (keys.some((k) => this.misses.blocked(k))) throw new AppError('RATE_LIMITED', 429);
    const room = await this.find(code);
    if (room) return room;
    keys.forEach((k) => this.misses.hit(k));
    throw new AppError('ROOM_NOT_FOUND', 404);
  }
  /** Reloads one of a player's own packs wherever it is in use, after a change. */
  async refreshPack(id: string): Promise<void> {
    for (const room of this.list())
      if (room.data.packs.includes(id)) room.usePacks(await this.deps.store.loadPacks(room.data.packs));
  }
  async get(code: string): Promise<Room> {
    const room = await this.find(code);
    if (!room) throw new AppError('ROOM_NOT_FOUND', 404);
    return room;
  }

  list(): Room[] {
    return [...this.rooms.values()];
  }
  publicRooms(): Room[] {
    return this.list().filter(
      (r) =>
        r.data.visibility === 'public' && !r.data.locked && r.connectionCount > 0 && r.seats.length < r.data.capacity,
    );
  }
  stats() {
    const rooms = this.list();
    return {
      rooms: rooms.length,
      games: rooms.filter((r) => r.isLive).length,
      players: rooms.reduce((n, r) => n + r.seats.length, 0),
      connections: rooms.reduce((n, r) => n + r.connectionCount, 0),
    };
  }
  /** Drops a user everywhere at once, for suspension and account deletion. */
  evict(userId: string) {
    for (const room of this.list()) if (room.isMember(userId)) room.evict(userId);
  }
  /** Saves every room so games survive a deploy. */
  async shutdown(): Promise<void> {
    clearInterval(this.sweeper);
    await Promise.all(
      this.list().map(async (r) => {
        await r.flush();
        r.dispose();
      }),
    );
    this.rooms.clear();
  }
}
