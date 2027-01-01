import { and, count, desc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AppError, containsBlockedText, passwordSchema, preferencesSchema, updateProfileSchema } from '@wanger/shared';
import { schema } from '@wanger/database';
import type { Services } from '../services.ts';
import { hashPassword, verifyPassword } from '../lib/crypto.ts';
import { PAGE_SIZE, pageQuery, parse, requireUser, uuidParam } from '../lib/http.ts';

const t = schema;

export function meRoutes(app: FastifyInstance, { db, rooms, content }: Services): void {
  app.get('/api/me', async (req) => {
    if (!req.user) return { user: null };
    const { id } = req.user;
    const [[user], [profile], [preferences], favorites, accounts] = await Promise.all([
      db.select().from(t.users).where(eq(t.users.id, id)),
      db.select().from(t.userProfiles).where(eq(t.userProfiles.userId, id)),
      db.select().from(t.userPreferences).where(eq(t.userPreferences.userId, id)),
      db.select({ gameId: t.favorites.gameId }).from(t.favorites).where(eq(t.favorites.userId, id)),
      db
        .select({ provider: t.authenticationAccounts.provider })
        .from(t.authenticationAccounts)
        .where(eq(t.authenticationAccounts.userId, id)),
    ]);
    const { userId: _u, updatedAt: _a, ...prefs } = preferences!;
    return {
      user: {
        id,
        role: user!.role,
        isGuest: user!.isGuest,
        email: user!.email,
        emailVerified: Boolean(user!.emailVerifiedAt),
        suspendedUntil: user!.suspendedUntil,
        displayName: profile!.displayName,
        avatar: profile!.avatar,
        bio: profile!.bio,
        friendCode: profile!.friendCode,
        createdAt: user!.createdAt,
        preferences: prefs,
        favorites: favorites.map((f) => f.gameId),
        providers: accounts.map((a) => a.provider),
      },
    };
  });
  app.patch('/api/me/profile', async (req, reply) => {
    const user = requireUser(req);
    const body = parse(updateProfileSchema, req.body);
    if (
      containsBlockedText(`${body.displayName ?? ''} ${body.bio ?? ''}`) ||
      containsBlockedText(body.displayName ?? '')
    )
      throw new AppError('TEXT_BLOCKED');
    if (Object.keys(body).length) await db.update(t.userProfiles).set(body).where(eq(t.userProfiles.userId, user.id));
    return reply.status(204).send();
  });
  app.patch('/api/me/preferences', async (req, reply) => {
    const user = requireUser(req);
    const body = parse(preferencesSchema, req.body);
    if (Object.keys(body).length)
      await db.update(t.userPreferences).set(body).where(eq(t.userPreferences.userId, user.id));
    return reply.status(204).send();
  });

  app.put('/api/me/favorites/:gameId', async (req, reply) => {
    const user = requireUser(req);
    const { gameId } = parse(z.object({ gameId: z.string().max(60) }), req.params);
    if (!content.isPublished(gameId)) throw new AppError('NOT_FOUND', 404);
    await db.insert(t.favorites).values({ userId: user.id, gameId }).onConflictDoNothing();
    return reply.status(204).send();
  });
  app.delete('/api/me/favorites/:gameId', async (req, reply) => {
    const user = requireUser(req);
    const { gameId } = parse(z.object({ gameId: z.string().max(60) }), req.params);
    await db.delete(t.favorites).where(and(eq(t.favorites.userId, user.id), eq(t.favorites.gameId, gameId)));
    return reply.status(204).send();
  });

  app.get('/api/me/history', async (req) => {
    const user = requireUser(req);
    const { page } = parse(pageQuery, req.query);
    const mine = eq(t.playerScores.userId, user.id);
    const [rows, [total]] = await Promise.all([
      db
        .select({
          sessionId: t.playerScores.sessionId,
          gameId: t.gameSessions.gameId,
          score: t.playerScores.score,
          rank: t.playerScores.rank,
          won: t.playerScores.won,
          endedAt: t.gameSessions.endedAt,
        })
        .from(t.playerScores)
        .innerJoin(t.gameSessions, eq(t.gameSessions.id, t.playerScores.sessionId))
        .where(mine)
        .orderBy(desc(t.gameSessions.startedAt))
        .limit(PAGE_SIZE)
        .offset((page - 1) * PAGE_SIZE),
      db.select({ n: count() }).from(t.playerScores).where(mine),
    ]);
    const sizes = rows.length
      ? await db
          .select({ id: t.playerScores.sessionId, n: count() })
          .from(t.playerScores)
          .where(
            inArray(
              t.playerScores.sessionId,
              rows.map((r) => r.sessionId),
            ),
          )
          .groupBy(t.playerScores.sessionId)
      : [];
    return {
      items: rows.map((r) => ({ ...r, players: sizes.find((s) => s.id === r.sessionId)?.n ?? 1 })),
      total: total!.n,
      pageSize: PAGE_SIZE,
    };
  });
  /** Full result of a past game, for people who took part in it. */
  app.get('/api/me/history/:id', async (req) => {
    const user = requireUser(req);
    const id = uuidParam(req);
    const players = await db
      .select()
      .from(t.playerScores)
      .where(eq(t.playerScores.sessionId, id))
      .orderBy(t.playerScores.rank);
    if (!players.some((p) => p.userId === user.id)) throw new AppError('NOT_FOUND', 404);
    const [[session], [result], rounds] = await Promise.all([
      db.select().from(t.gameSessions).where(eq(t.gameSessions.id, id)),
      db.select().from(t.gameResults).where(eq(t.gameResults.sessionId, id)),
      db
        .select({ round: t.gameRounds.round, scores: t.gameRounds.scores })
        .from(t.gameRounds)
        .where(eq(t.gameRounds.sessionId, id))
        .orderBy(t.gameRounds.position),
    ]);
    return {
      gameId: session!.gameId,
      startedAt: session!.startedAt,
      endedAt: session!.endedAt,
      outcome: result?.result.outcome ?? null,
      rounds,
      players: players.map(({ seatId, name, score, rank, won, userId }) => ({
        seatId,
        name,
        score,
        rank,
        won,
        me: userId === user.id,
      })),
    };
  });
  app.get('/api/me/achievements', async (req) => {
    const user = requireUser(req);
    const rows = await db
      .select({ id: t.achievements.id, icon: t.achievements.icon, earnedAt: t.userAchievements.earnedAt })
      .from(t.achievements)
      .leftJoin(
        t.userAchievements,
        and(eq(t.userAchievements.achievementId, t.achievements.id), eq(t.userAchievements.userId, user.id)),
      )
      .orderBy(t.achievements.sortOrder);
    return { items: rows };
  });

  // ── Security settings ─────────────────────────────────────────────────────
  app.get('/api/me/sessions', async (req) => {
    const user = requireUser(req);
    const rows = await db
      .select()
      .from(t.sessions)
      .where(eq(t.sessions.userId, user.id))
      .orderBy(desc(t.sessions.lastUsedAt));
    return {
      items: rows.map((s) => ({
        id: s.id,
        userAgent: s.userAgent,
        lastUsedAt: s.lastUsedAt,
        current: s.id === user.sessionId,
      })),
    };
  });
  app.delete('/api/me/sessions', async (req, reply) => {
    const user = requireUser(req);
    await app.auth.endAll(user.id, user.sessionId);
    return reply.status(204).send();
  });
  app.delete('/api/me/sessions/:id', async (req, reply) => {
    const user = requireUser(req);
    await db.delete(t.sessions).where(and(eq(t.sessions.id, uuidParam(req)), eq(t.sessions.userId, user.id)));
    return reply.status(204).send();
  });

  const storedHash = async (userId: string) =>
    (
      await db
        .select({ hash: t.authenticationAccounts.passwordHash })
        .from(t.authenticationAccounts)
        .where(and(eq(t.authenticationAccounts.userId, userId), eq(t.authenticationAccounts.provider, 'password')))
    )[0]?.hash;
  const sensitive = { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } };

  app.post('/api/me/password', sensitive, async (req, reply) => {
    const user = requireUser(req);
    const body = parse(z.object({ current: z.string().max(128).default(''), password: passwordSchema }), req.body);
    if (user.isGuest) throw new AppError('ACCOUNT_REQUIRED', 403);
    const current = await storedHash(user.id);
    if (current && !(await verifyPassword(current, body.current))) throw new AppError('INVALID_CREDENTIALS', 401);
    const passwordHash = await hashPassword(body.password);
    const a = t.authenticationAccounts;
    await db
      .insert(a)
      .values({ userId: user.id, provider: 'password', providerAccountId: user.id, passwordHash })
      .onConflictDoUpdate({ target: [a.userId, a.provider], set: { passwordHash, updatedAt: new Date() } });
    await app.auth.endAll(user.id, user.sessionId);
    return reply.status(204).send();
  });
  /** Permanent. Scores stay for the other players, without a name or link to this person. */
  app.delete('/api/me', sensitive, async (req, reply) => {
    const user = requireUser(req);
    const { password } = parse(z.object({ password: z.string().max(128).default('') }), req.body);
    const current = await storedHash(user.id);
    if (current && !(await verifyPassword(current, password))) throw new AppError('INVALID_CREDENTIALS', 401);
    rooms.evict(user.id);
    await db.transaction(async (tx) => {
      await tx.update(t.playerScores).set({ name: '' }).where(eq(t.playerScores.userId, user.id));
      await tx.delete(t.users).where(eq(t.users.id, user.id));
    });
    void reply.clearCookie(app.auth.cookieName, { path: '/' });
    return reply.status(204).send();
  });
}
