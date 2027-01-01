import { and, count, desc, eq, gte, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AppError, containsBlockedText, roomCodeSchema, text } from '@wanger/shared';
import { schema, type Db } from '@wanger/database';
import type { Services } from '../services.ts';
import { randomCode } from '../lib/crypto.ts';
import { parse, requireAccount, requireUser, uuidParam } from '../lib/http.ts';

const t = schema;
const MAX_FRIENDS = 200;
const MAX_GROUPS = 20;
const MAX_GROUP_MEMBERS = 50;
const pair = (a: string, b: string) => (a < b ? { userA: a, userB: b } : { userA: b, userB: a });
const isPair = (a: string, b: string) => {
  const p = pair(a, b);
  return and(eq(t.friendships.userA, p.userA), eq(t.friendships.userB, p.userB));
};

export async function areFriends(db: Db, a: string, b: string): Promise<boolean> {
  const [row] = await db.select({ at: t.friendships.acceptedAt }).from(t.friendships).where(isPair(a, b));
  return Boolean(row?.at);
}
export async function isBlockedBetween(db: Db, a: string, b: string): Promise<boolean> {
  const b1 = t.userBlocks;
  const rows = await db
    .select({ x: b1.blockerId })
    .from(b1)
    .where(or(and(eq(b1.blockerId, a), eq(b1.blockedId, b)), and(eq(b1.blockerId, b), eq(b1.blockedId, a))))
    .limit(1);
  return rows.length > 0;
}

export function socialRoutes(app: FastifyInstance, { db, rooms }: Services): void {
  app.get('/api/friends', async (req) => {
    const me = requireAccount(req).id;
    const f = t.friendships;
    const rows = await db
      .select({
        userA: f.userA,
        userB: f.userB,
        requestedBy: f.requestedBy,
        acceptedAt: f.acceptedAt,
        id: t.userProfiles.userId,
        name: t.userProfiles.displayName,
        avatar: t.userProfiles.avatar,
      })
      .from(f)
      .innerJoin(
        t.userProfiles,
        eq(t.userProfiles.userId, sql`case when ${f.userA} = ${me} then ${f.userB} else ${f.userA} end`),
      )
      .where(or(eq(f.userA, me), eq(f.userB, me)))
      .orderBy(t.userProfiles.displayName);
    const person = ({ id, name, avatar }: (typeof rows)[number]) => ({ id, name, avatar });
    return {
      friends: rows.filter((r) => r.acceptedAt).map(person),
      incoming: rows.filter((r) => !r.acceptedAt && r.requestedBy !== me).map(person),
      outgoing: rows.filter((r) => !r.acceptedAt && r.requestedBy === me).map(person),
    };
  });
  /** By friend code, or by a seat in a room both people are in. Never by name or email. */
  app.post('/api/friends', { config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (req, reply) => {
    const me = requireAccount(req).id;
    const body = parse(
      z.union([
        z.object({ code: z.string().trim().toUpperCase().min(6).max(12) }),
        z.object({ roomCode: roomCodeSchema, seatId: z.string().max(64) }),
        z.object({ userId: z.uuid() }),
      ]),
      req.body,
    );
    let other: string | null | undefined;
    if ('code' in body)
      other = (
        await db
          .select({ id: t.userProfiles.userId })
          .from(t.userProfiles)
          .where(eq(t.userProfiles.friendCode, body.code))
      )[0]?.id;
    else if ('userId' in body) other = (await recentPlayers(me)).find((p) => p.id === body.userId)?.id;
    else {
      const room = await rooms.find(body.roomCode);
      if (room?.isMember(me)) other = room.userOfSeat(body.seatId);
    }
    if (!other) throw new AppError('NOT_FOUND', 404);
    if (other === me) throw new AppError('INVALID_TARGET');
    const [target] = await db
      .select({ guest: t.users.isGuest, allow: t.userPreferences.allowFriendRequests })
      .from(t.users)
      .innerJoin(t.userPreferences, eq(t.userPreferences.userId, t.users.id))
      .where(eq(t.users.id, other));
    // One answer for every refusal, so nobody learns that they were blocked.
    if (!target || target.guest || !target.allow || (await isBlockedBetween(db, me, other)))
      throw new AppError('NOT_FOUND', 404);
    const [mine] = await db
      .select({ n: count() })
      .from(t.friendships)
      .where(or(eq(t.friendships.userA, me), eq(t.friendships.userB, me)));
    if (mine!.n >= MAX_FRIENDS) throw new AppError('LIMIT_REACHED', 409);
    const [created] = await db
      .insert(t.friendships)
      .values({ ...pair(me, other), requestedBy: me })
      .onConflictDoNothing()
      .returning();
    // Both asked each other: that is an acceptance.
    if (!created)
      await db
        .update(t.friendships)
        .set({ acceptedAt: new Date() })
        .where(and(isPair(me, other), ne(t.friendships.requestedBy, me), isNull(t.friendships.acceptedAt)));
    return reply.status(204).send();
  });
  app.post('/api/friends/:id/accept', async (req, reply) => {
    const me = requireAccount(req).id;
    const rows = await db
      .update(t.friendships)
      .set({ acceptedAt: new Date() })
      .where(and(isPair(me, uuidParam(req)), ne(t.friendships.requestedBy, me), isNull(t.friendships.acceptedAt)))
      .returning();
    if (!rows.length) throw new AppError('NOT_FOUND', 404);
    return reply.status(204).send();
  });
  app.delete('/api/friends/:id', async (req, reply) => {
    const me = requireAccount(req).id;
    await db.delete(t.friendships).where(isPair(me, uuidParam(req)));
    return reply.status(204).send();
  });

  async function recentPlayers(me: string) {
    const mine = t.playerScores;
    const recent = db
      .select({ id: mine.sessionId })
      .from(mine)
      .innerJoin(t.gameSessions, eq(t.gameSessions.id, mine.sessionId))
      .where(eq(mine.userId, me))
      .orderBy(desc(t.gameSessions.startedAt))
      .limit(20);
    const rows = await db
      .selectDistinct({ id: t.users.id, name: t.userProfiles.displayName, avatar: t.userProfiles.avatar })
      .from(mine)
      .innerJoin(t.users, eq(t.users.id, mine.userId))
      .innerJoin(t.userProfiles, eq(t.userProfiles.userId, t.users.id))
      .where(
        and(
          inArray(mine.sessionId, recent),
          ne(mine.userId, me),
          eq(t.users.isGuest, false),
          sql`not exists (select 1 from ${t.userBlocks} b where (b.blocker_id = ${me} and b.blocked_id = ${t.users.id}) or (b.blocked_id = ${me} and b.blocker_id = ${t.users.id}))`,
        ),
      )
      .limit(30);
    return rows;
  }
  app.get('/api/recent-players', async (req) => ({ items: await recentPlayers(requireAccount(req).id) }));

  // ── Blocking ──────────────────────────────────────────────────────────────
  app.get('/api/blocks', async (req) => {
    const me = requireUser(req).id;
    const rows = await db
      .select({ id: t.userBlocks.blockedId, name: t.userProfiles.displayName, avatar: t.userProfiles.avatar })
      .from(t.userBlocks)
      .innerJoin(t.userProfiles, eq(t.userProfiles.userId, t.userBlocks.blockedId))
      .where(eq(t.userBlocks.blockerId, me));
    return { items: rows };
  });
  app.post('/api/blocks', async (req, reply) => {
    const me = requireUser(req).id;
    const body = parse(
      z.union([z.object({ userId: z.uuid() }), z.object({ roomCode: roomCodeSchema, seatId: z.string().max(64) })]),
      req.body,
    );
    let other: string | null = null;
    if ('userId' in body) other = body.userId;
    else {
      const room = await rooms.find(body.roomCode);
      if (room?.isMember(me)) other = room.userOfSeat(body.seatId);
    }
    if (!other || other === me) throw new AppError('INVALID_TARGET');
    const [exists] = await db.select({ id: t.users.id }).from(t.users).where(eq(t.users.id, other));
    if (!exists) throw new AppError('NOT_FOUND', 404);
    await db.transaction(async (tx) => {
      await tx.insert(t.userBlocks).values({ blockerId: me, blockedId: other }).onConflictDoNothing();
      await tx.delete(t.friendships).where(isPair(me, other));
    });
    return reply.status(204).send();
  });
  app.delete('/api/blocks/:id', async (req, reply) => {
    const me = requireUser(req).id;
    await db
      .delete(t.userBlocks)
      .where(and(eq(t.userBlocks.blockerId, me), eq(t.userBlocks.blockedId, uuidParam(req))));
    return reply.status(204).send();
  });

  // ── Private groups ────────────────────────────────────────────────────────
  const requireMember = async (groupId: string, userId: string) => {
    const [row] = await db
      .select({ g: t.groups })
      .from(t.groups)
      .innerJoin(t.groupMembers, eq(t.groupMembers.groupId, t.groups.id))
      .where(and(eq(t.groups.id, groupId), eq(t.groupMembers.userId, userId)));
    if (!row) throw new AppError('NOT_FOUND', 404);
    return row.g;
  };
  const groupCount = async (userId: string) =>
    (await db.select({ n: count() }).from(t.groupMembers).where(eq(t.groupMembers.userId, userId)))[0]!.n;

  app.get('/api/groups', async (req) => {
    const me = requireAccount(req).id;
    const rows = await db
      .select({
        id: t.groups.id,
        name: t.groups.name,
        kind: t.groups.kind,
        ownerId: t.groups.ownerId,
        members: sql<number>`(select count(*)::int from ${t.groupMembers} m where m.group_id = ${t.groups.id})`,
      })
      .from(t.groups)
      .innerJoin(t.groupMembers, eq(t.groupMembers.groupId, t.groups.id))
      .where(eq(t.groupMembers.userId, me))
      .orderBy(t.groups.name);
    return { items: rows.map(({ ownerId, ...g }) => ({ ...g, owner: ownerId === me })) };
  });
  app.post('/api/groups', async (req, reply) => {
    const me = requireAccount(req).id;
    const body = parse(
      z.object({ name: text(40, 2), kind: z.enum(['friends', 'family', 'class']).default('friends') }),
      req.body,
    );
    if (containsBlockedText(body.name)) throw new AppError('TEXT_BLOCKED');
    if ((await groupCount(me)) >= MAX_GROUPS) throw new AppError('LIMIT_REACHED', 409);
    const id = await db.transaction(async (tx) => {
      const [g] = await tx
        .insert(t.groups)
        .values({ ...body, ownerId: me, joinCode: randomCode(10) })
        .returning({ id: t.groups.id });
      await tx.insert(t.groupMembers).values({ groupId: g!.id, userId: me });
      return g!.id;
    });
    return reply.status(201).send({ id });
  });
  app.post('/api/groups/join', { config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } }, async (req) => {
    const me = requireAccount(req).id;
    const { code } = parse(z.object({ code: z.string().trim().toUpperCase().length(10) }), req.body);
    if ((await groupCount(me)) >= MAX_GROUPS) throw new AppError('LIMIT_REACHED', 409);
    return db.transaction(async (tx) => {
      const [g] = await tx.select().from(t.groups).where(eq(t.groups.joinCode, code)).for('update');
      if (!g) throw new AppError('NOT_FOUND', 404);
      const [size] = await tx.select({ n: count() }).from(t.groupMembers).where(eq(t.groupMembers.groupId, g.id));
      if (size!.n >= MAX_GROUP_MEMBERS) throw new AppError('LIMIT_REACHED', 409);
      await tx.insert(t.groupMembers).values({ groupId: g.id, userId: me }).onConflictDoNothing();
      return { id: g.id };
    });
  });
  app.get('/api/groups/:id', async (req) => {
    const me = requireAccount(req).id;
    const g = await requireMember(uuidParam(req), me);
    const { days } = parse(z.object({ days: z.coerce.number().int().min(1).max(3650).default(30) }), req.query);
    const since = new Date(Date.now() - days * 86_400_000);
    // Only games at least two members played together count towards the table.
    const shared = db
      .select({ id: t.playerScores.sessionId })
      .from(t.playerScores)
      .innerJoin(
        t.groupMembers,
        and(eq(t.groupMembers.userId, t.playerScores.userId), eq(t.groupMembers.groupId, g.id)),
      )
      .innerJoin(t.gameSessions, eq(t.gameSessions.id, t.playerScores.sessionId))
      .where(gte(t.gameSessions.startedAt, since))
      .groupBy(t.playerScores.sessionId)
      .having(sql`count(*) >= 2`);
    const rows = await db
      .select({
        id: t.groupMembers.userId,
        name: t.userProfiles.displayName,
        avatar: t.userProfiles.avatar,
        played: sql<number>`count(${t.playerScores.sessionId})::int`,
        won: sql<number>`(count(*) filter (where ${t.playerScores.won}))::int`,
      })
      .from(t.groupMembers)
      .innerJoin(t.userProfiles, eq(t.userProfiles.userId, t.groupMembers.userId))
      .leftJoin(
        t.playerScores,
        and(eq(t.playerScores.userId, t.groupMembers.userId), inArray(t.playerScores.sessionId, shared)),
      )
      .where(eq(t.groupMembers.groupId, g.id))
      .groupBy(t.groupMembers.userId, t.userProfiles.displayName, t.userProfiles.avatar);
    rows.sort((a, b) => b.won - a.won || b.played - a.played || a.name.localeCompare(b.name));
    return { id: g.id, name: g.name, kind: g.kind, joinCode: g.joinCode, owner: g.ownerId === me, members: rows };
  });
  app.delete('/api/groups/:id/members/:userId', async (req, reply) => {
    const me = requireAccount(req).id;
    const g = await requireMember(uuidParam(req), me);
    const who = uuidParam(req, 'userId');
    if (who !== me && g.ownerId !== me) throw new AppError('FORBIDDEN', 403);
    // An owner leaving dissolves the group; nobody is made responsible without asking.
    if (who === g.ownerId) await db.delete(t.groups).where(eq(t.groups.id, g.id));
    else await db.delete(t.groupMembers).where(and(eq(t.groupMembers.groupId, g.id), eq(t.groupMembers.userId, who)));
    return reply.status(204).send();
  });
}
