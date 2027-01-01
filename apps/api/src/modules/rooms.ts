import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AppError,
  containsBlockedText,
  createRoomSchema,
  PACK_LIMITS,
  reportSchema,
  roomCodeSchema,
} from '@wanger/shared';
import { schema } from '@wanger/database';
import type { Room } from '../realtime/room.ts';
import type { Services } from '../services.ts';
import { parse, requireAccount, requireUser } from '../lib/http.ts';
import { loadOwnPacks } from './packs.ts';
import { areFriends, isBlockedBetween } from './social.ts';
import { matchTeamFor } from './tournaments.ts';

const t = schema;

export function roomRoutes(app: FastifyInstance, services: Services): void {
  const { db, rooms, env, metrics } = services;
  const scale = env.RATE_LIMIT_SCALE;

  const codeOf = (req: FastifyRequest) => {
    const { code } = req.params as { code?: string };
    const parsed = roomCodeSchema.safeParse(code);
    if (!parsed.success) throw new AppError('ROOM_NOT_FOUND', 404);
    return parsed.data;
  };
  const lookup = (req: FastifyRequest): Promise<Room> =>
    rooms.lookup(codeOf(req), [`ip:${req.ip}`, ...(req.user ? [`user:${req.user.id}`] : [])]);
  /** Enough to decide whether to join, and nothing about who is inside. */
  const card = (room: Room) => ({
    code: room.code,
    name: room.data.name,
    gameId: room.data.gameId,
    locale: room.data.locale,
    players: room.seats.length,
    capacity: room.data.capacity,
    playing: room.isLive,
    locked: room.data.locked,
  });

  app.post(
    '/api/rooms',
    { config: { rateLimit: { max: 20 * scale, timeWindow: '10 minutes' } } },
    async (req, reply) => {
      const user = requireUser(req);
      const body = parse(createRoomSchema, req.body);
      if (containsBlockedText(body.name)) throw new AppError('TEXT_BLOCKED');
      const room = await rooms.create(user, body);
      return reply.status(201).send({ code: room.code });
    },
  );
  app.get('/api/rooms/public', async () => ({ items: rooms.publicRooms().slice(0, 60).map(card) }));
  app.get('/api/rooms/mine', async (req) => {
    const user = requireUser(req);
    const rows = await db
      .select({ code: t.rooms.code, name: t.rooms.name, gameId: t.rooms.gameId })
      .from(t.roomPlayers)
      .innerJoin(t.rooms, eq(t.rooms.id, t.roomPlayers.roomId))
      .where(
        and(
          eq(t.roomPlayers.userId, user.id),
          eq(t.roomPlayers.isPrimary, true),
          isNull(t.roomPlayers.leftAt),
          isNull(t.rooms.closedAt),
        ),
      )
      .orderBy(desc(t.rooms.lastActiveAt))
      .limit(5);
    return { items: rows };
  });
  app.get('/api/rooms/:code', { config: { rateLimit: { max: 60 * scale, timeWindow: '1 minute' } } }, async (req) => {
    const room = await lookup(req);
    return { ...card(room), member: req.user ? room.isMember(req.user.id) : false };
  });
  app.post(
    '/api/rooms/:code/join',
    { config: { rateLimit: { max: 30 * scale, timeWindow: '1 minute' } } },
    async (req) => {
      const user = requireUser(req);
      const room = await lookup(req);
      let team: number | null = null;
      if (!room.isMember(user.id)) {
        room.assertCanJoin(user.id);
        if (room.data.tournamentMatch) {
          team = await matchTeamFor(db, room.data.tournamentMatch, user.id);
          if (team === null) throw new AppError('FORBIDDEN', 403);
        }
        // A person is never seated with someone they blocked as host, or who blocked them.
        if (await isBlockedBetween(db, user.id, room.data.hostUserId)) throw new AppError('ROOM_NOT_FOUND', 404);
        metrics.track('room_joined');
      }
      await room.join(user, team);
      await db
        .update(t.roomInvitations)
        .set({ respondedAt: new Date() })
        .where(and(eq(t.roomInvitations.roomId, room.data.id), eq(t.roomInvitations.toUserId, user.id)));
      return { code: room.code };
    },
  );

  /** The host switches their own question packs on or off for this room. */
  app.put('/api/rooms/:code/packs', async (req, reply) => {
    const user = requireAccount(req);
    const { packs } = parse(z.object({ packs: z.array(z.uuid()).max(PACK_LIMITS.packs) }), req.body);
    const room = await lookup(req);
    if (room.data.hostUserId !== user.id) throw new AppError('HOST_ONLY', 403);
    const wanted = [...new Set(packs)];
    const own = wanted.length
      ? await db
          .select({ id: t.questionPacks.id })
          .from(t.questionPacks)
          .where(and(inArray(t.questionPacks.id, wanted), eq(t.questionPacks.ownerId, user.id)))
      : [];
    if (own.length !== wanted.length) throw new AppError('NOT_FOUND', 404);
    room.usePacks(await loadOwnPacks(db, wanted));
    return reply.status(204).send();
  });

  // ── Invitations between friends ───────────────────────────────────────────
  app.post(
    '/api/rooms/:code/invitations',
    { config: { rateLimit: { max: 20, timeWindow: '5 minutes' } } },
    async (req, reply) => {
      const user = requireAccount(req);
      const { userId } = parse(z.object({ userId: z.uuid() }), req.body);
      const room = await lookup(req);
      if (!room.isMember(user.id)) throw new AppError('NOT_IN_ROOM', 403);
      // Friends only: strangers can never send anything to a player.
      if (!(await areFriends(db, user.id, userId))) throw new AppError('FORBIDDEN', 403);
      await db
        .insert(t.roomInvitations)
        .values({ roomId: room.data.id, fromUserId: user.id, toUserId: userId })
        .onConflictDoUpdate({
          target: [t.roomInvitations.roomId, t.roomInvitations.toUserId],
          set: { respondedAt: null, fromUserId: user.id, createdAt: new Date() },
        });
      return reply.status(204).send();
    },
  );
  app.get('/api/invitations', async (req) => {
    const user = requireUser(req);
    const rows = await db
      .select({
        id: t.roomInvitations.id,
        code: t.rooms.code,
        gameId: t.rooms.gameId,
        from: t.userProfiles.displayName,
        avatar: t.userProfiles.avatar,
        createdAt: t.roomInvitations.createdAt,
      })
      .from(t.roomInvitations)
      .innerJoin(t.rooms, eq(t.rooms.id, t.roomInvitations.roomId))
      .innerJoin(t.userProfiles, eq(t.userProfiles.userId, t.roomInvitations.fromUserId))
      .where(
        and(eq(t.roomInvitations.toUserId, user.id), isNull(t.roomInvitations.respondedAt), isNull(t.rooms.closedAt)),
      )
      .orderBy(desc(t.roomInvitations.createdAt))
      .limit(20);
    return { items: rows };
  });
  app.delete('/api/invitations/:id', async (req, reply) => {
    const user = requireUser(req);
    const { id } = parse(z.object({ id: z.uuid() }), req.params);
    await db
      .update(t.roomInvitations)
      .set({ respondedAt: new Date() })
      .where(and(eq(t.roomInvitations.id, id), eq(t.roomInvitations.toUserId, user.id)));
    return reply.status(204).send();
  });

  // ── Reports ───────────────────────────────────────────────────────────────
  app.post('/api/reports', { config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } }, async (req, reply) => {
    const user = requireUser(req);
    const body = parse(reportSchema.extend({ seatId: z.string().max(64).optional() }), req.body);
    let targetUserId = body.targetUserId ?? null;
    let roomId: string | null = null;
    if (body.roomCode) {
      const room = await rooms.find(body.roomCode);
      if (!room?.isMember(user.id)) throw new AppError('NOT_IN_ROOM', 403);
      roomId = room.data.id;
      if (body.seatId) targetUserId = room.userOfSeat(body.seatId);
    }
    if (targetUserId === user.id) throw new AppError('INVALID_TARGET');
    if (!targetUserId && !roomId) throw new AppError('VALIDATION', 400, { field: 'targetUserId' });
    await db
      .insert(t.reports)
      .values({ reporterId: user.id, targetUserId, roomId, reason: body.reason, details: body.details });
    metrics.track('report_filed', body.reason);
    return reply.status(204).send();
  });
}
