import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  AppError,
  CATEGORY_IDS,
  contentItemInputSchema,
  contentStatusSchema,
  LOCALES,
  packInputSchema,
  roleSchema,
  roomCodeSchema,
  text,
  type ContentStatus,
} from '@wanger/shared';
import { schema, type Tx } from '@wanger/database';
import { getGame } from '@wanger/game-engine';
import type { Services } from '../services.ts';
import { randomToken } from '../lib/crypto.ts';
import { PAGE_SIZE, pageQuery, parse, requirePermission, uuidParam } from '../lib/http.ts';

const t = schema;
/** Content always passes through review before players see it. */
const NEXT: Record<ContentStatus, ContentStatus[]> = {
  draft: ['review', 'archived'],
  review: ['draft', 'published'],
  published: ['archived', 'draft'],
  archived: ['draft'],
};
const maskEmail = (email: string | null) => email && email.replace(/^(.).*(@.*)$/, '$1•••$2');
const like = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

export function adminRoutes(app: FastifyInstance, services: Services): void {
  const { db, rooms, content, metrics } = services;
  const audit = (tx: Tx, actorId: string, action: string, target: string, details: Record<string, unknown> = {}) =>
    tx.insert(t.auditLogs).values({ actorId, action, target, details });
  const checkStatus = (from: ContentStatus, to: ContentStatus) => {
    if (from !== to && !NEXT[from].includes(to)) throw new AppError('CONFLICT', 409, { from, to });
  };
  const page = (q: { page: number }) => ({ limit: PAGE_SIZE, offset: (q.page - 1) * PAGE_SIZE });

  app.get('/api/admin/overview', async (req) => {
    requirePermission(req, 'health.read');
    const since = new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10);
    const day = new Date(Date.now() - 86_400_000);
    const week = new Date(Date.now() - 7 * 86_400_000);
    const month = new Date(Date.now() - 30 * 86_400_000);
    const started = performance.now();
    await db.execute(sql`select 1`);
    const databaseMs = performance.now() - started;
    const [daily, [users], [open], [active], [returning], [duration], popular, cohorts, activity, perGame] =
      await Promise.all([
        db.select().from(t.analyticsDaily).where(gte(t.analyticsDaily.day, since)).orderBy(asc(t.analyticsDaily.day)),
        db
          .select({
            accounts: sql<number>`(count(*) filter (where not ${t.users.isGuest}))::int`,
            guests: sql<number>`(count(*) filter (where ${t.users.isGuest}))::int`,
          })
          .from(t.users),
        db.select({ n: count() }).from(t.reports).where(eq(t.reports.status, 'open')),
        db.select({ n: count() }).from(t.users).where(gte(t.users.lastSeenAt, day)),
        // Retention: of accounts older than a week, how many came back during the last week.
        db
          .select({ old: count(), back: sql<number>`(count(*) filter (where ${t.users.lastSeenAt} >= ${week}))::int` })
          .from(t.users)
          .where(and(eq(t.users.isGuest, false), sql`${t.users.createdAt} < ${week}`)),
        db
          .select({
            seconds: sql<
              number | null
            >`avg(extract(epoch from ${t.gameSessions.endedAt} - ${t.gameSessions.startedAt}))::int`,
          })
          .from(t.gameSessions)
          .where(and(eq(t.gameSessions.status, 'COMPLETED'), gte(t.gameSessions.startedAt, week))),
        db
          .select({ categoryId: t.games.categoryId, n: count() })
          .from(t.gameSessions)
          .innerJoin(t.games, eq(t.games.id, t.gameSessions.gameId))
          .where(gte(t.gameSessions.startedAt, week))
          .groupBy(t.games.categoryId)
          .orderBy(desc(count())),
        // Of the people who joined N or more days ago, how many played again on day N exactly.
        // Guests are deleted after a month away, so day 30 can only be measured for accounts.
        db.execute<{ day: number; eligible: number; returned: number }>(sql`
        select v.n as day, count(*)::int as eligible,
          (count(*) filter (where exists (
            select 1 from ${t.userActivity} a
            where a.user_id = u.id and a.day = (u.created_at at time zone 'utc')::date + v.n)))::int as returned
        from ${t.users} u cross join (values (1), (7), (30)) v(n)
        where (u.created_at at time zone 'utc')::date
          between (now() at time zone 'utc')::date - case v.n when 30 then 60 else 28 end
          and (now() at time zone 'utc')::date - v.n - 1
          and (v.n < 30 or not u.is_guest)
        group by v.n order by v.n`),
        db
          .select({ day: t.userActivity.day, people: count() })
          .from(t.userActivity)
          .where(gte(t.userActivity.day, since))
          .groupBy(t.userActivity.day)
          .orderBy(asc(t.userActivity.day)),
        db
          .select({
            gameId: t.gameSessions.gameId,
            started: count(),
            completed: sql<number>`(count(*) filter (where ${t.gameSessions.status} = 'COMPLETED'))::int`,
            seconds: sql<
              number | null
            >`(avg(extract(epoch from ${t.gameSessions.endedAt} - ${t.gameSessions.startedAt}))
            filter (where ${t.gameSessions.status} = 'COMPLETED'))::int`,
          })
          .from(t.gameSessions)
          .where(gte(t.gameSessions.startedAt, month))
          .groupBy(t.gameSessions.gameId)
          .orderBy(desc(count())),
      ]);
    return {
      live: rooms.stats(),
      databaseMs: Math.round(databaseMs * 10) / 10,
      actionMs: { p50: metrics.percentile(50), p95: metrics.percentile(95), p99: metrics.percentile(99) },
      uptimeSeconds: Math.round(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / 1_048_576),
      accounts: users!.accounts,
      guests: users!.guests,
      activeToday: active!.n,
      openReports: open!.n,
      retention: { eligible: returning!.old, returned: returning!.back },
      averageGameSeconds: duration!.seconds,
      popular,
      cohorts: cohorts.rows,
      activity,
      perGame,
      daily,
    };
  });

  // ── Users ─────────────────────────────────────────────────────────────────
  app.get('/api/admin/users', async (req) => {
    const actor = requirePermission(req, 'users.read');
    const q = parse(pageQuery, req.query);
    const where = and(
      eq(t.users.isGuest, q.status === 'guest'),
      q.q
        ? or(
            ilike(t.userProfiles.displayName, like(q.q)),
            actor.role === 'admin' ? ilike(t.users.email, like(q.q)) : undefined,
          )
        : undefined,
    );
    const base = db
      .select({
        id: t.users.id,
        role: t.users.role,
        email: t.users.email,
        name: t.userProfiles.displayName,
        avatar: t.userProfiles.avatar,
        suspendedUntil: t.users.suspendedUntil,
        createdAt: t.users.createdAt,
        lastSeenAt: t.users.lastSeenAt,
      })
      .from(t.users)
      .innerJoin(t.userProfiles, eq(t.userProfiles.userId, t.users.id))
      .where(where);
    const [items, [total]] = await Promise.all([
      base
        .orderBy(desc(t.users.createdAt))
        .limit(PAGE_SIZE)
        .offset((q.page - 1) * PAGE_SIZE),
      db
        .select({ n: count() })
        .from(t.users)
        .innerJoin(t.userProfiles, eq(t.userProfiles.userId, t.users.id))
        .where(where),
    ]);
    return {
      items: items.map((u) => ({ ...u, email: actor.role === 'admin' ? u.email : maskEmail(u.email) })),
      total: total!.n,
      pageSize: PAGE_SIZE,
    };
  });
  app.post('/api/admin/users/:id/moderate', async (req, reply) => {
    const actor = requirePermission(req, 'users.moderate');
    const id = uuidParam(req);
    const body = parse(
      z.object({
        action: z.enum(['warn', 'suspend', 'unsuspend']),
        days: z.number().int().min(1).max(3650).default(7),
        reason: text(300, 3),
        reportId: z.uuid().optional(),
      }),
      req.body,
    );
    await db.transaction(async (tx) => {
      const [user] = await tx.select().from(t.users).where(eq(t.users.id, id)).for('update');
      if (!user) throw new AppError('NOT_FOUND', 404);
      // Staff cannot be moderated by peers or by themselves.
      if (user.id === actor.id || (user.role !== 'user' && actor.role !== 'admin') || user.role === 'admin')
        throw new AppError('FORBIDDEN', 403);
      const expiresAt = body.action === 'suspend' ? new Date(Date.now() + body.days * 86_400_000) : null;
      if (body.action !== 'warn') await tx.update(t.users).set({ suspendedUntil: expiresAt }).where(eq(t.users.id, id));
      if (body.action === 'suspend') await app.auth.endAll(id, undefined, tx);
      await tx
        .insert(t.moderationActions)
        .values({
          moderatorId: actor.id,
          targetUserId: id,
          reportId: body.reportId,
          action: body.action,
          reason: body.reason,
          expiresAt,
        });
      await audit(tx, actor.id, `user.${body.action}`, id, { days: body.action === 'suspend' ? body.days : undefined });
    });
    if (body.action === 'suspend') rooms.evict(id);
    return reply.status(204).send();
  });
  app.put('/api/admin/users/:id/role', async (req, reply) => {
    const actor = requirePermission(req, 'users.role');
    const id = uuidParam(req);
    const { role } = parse(z.object({ role: roleSchema }), req.body);
    if (id === actor.id) throw new AppError('FORBIDDEN', 403);
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(t.users)
        .set({ role })
        .where(and(eq(t.users.id, id), eq(t.users.isGuest, false)))
        .returning();
      if (!row) throw new AppError('NOT_FOUND', 404);
      await audit(tx, actor.id, 'user.role', id, { role });
    });
    return reply.status(204).send();
  });

  // ── Reports ───────────────────────────────────────────────────────────────
  app.get('/api/admin/reports', async (req) => {
    requirePermission(req, 'reports.manage');
    const q = parse(pageQuery, req.query);
    const where = q.status ? eq(t.reports.status, q.status) : undefined;
    const [items, [total]] = await Promise.all([
      db
        .select({
          id: t.reports.id,
          reason: t.reports.reason,
          details: t.reports.details,
          status: t.reports.status,
          createdAt: t.reports.createdAt,
          targetUserId: t.reports.targetUserId,
          targetName: t.userProfiles.displayName,
          roomCode: t.rooms.code,
        })
        .from(t.reports)
        .leftJoin(t.userProfiles, eq(t.userProfiles.userId, t.reports.targetUserId))
        .leftJoin(t.rooms, eq(t.rooms.id, t.reports.roomId))
        .where(where)
        .orderBy(desc(t.reports.createdAt))
        .limit(PAGE_SIZE)
        .offset((q.page - 1) * PAGE_SIZE),
      db.select({ n: count() }).from(t.reports).where(where),
    ]);
    return { items, total: total!.n, pageSize: PAGE_SIZE };
  });
  app.patch('/api/admin/reports/:id', async (req, reply) => {
    const actor = requirePermission(req, 'reports.manage');
    const id = uuidParam(req);
    const { status } = parse(z.object({ status: z.enum(['open', 'resolved', 'dismissed']) }), req.body);
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(t.reports)
        .set({ status, handledBy: actor.id, handledAt: new Date() })
        .where(eq(t.reports.id, id))
        .returning();
      if (!row) throw new AppError('NOT_FOUND', 404);
      await audit(tx, actor.id, 'report.update', id, { status });
    });
    return reply.status(204).send();
  });

  // ── Rooms ─────────────────────────────────────────────────────────────────
  app.get('/api/admin/rooms', async (req) => {
    requirePermission(req, 'rooms.monitor');
    return {
      items: rooms
        .list()
        .map((r) => ({
          code: r.code,
          name: r.data.name,
          visibility: r.data.visibility,
          gameId: r.data.gameId,
          status: r.status,
          seats: r.seats.length,
          connections: r.connectionCount,
        })),
    };
  });
  app.delete('/api/admin/rooms/:code', async (req, reply) => {
    const actor = requirePermission(req, 'rooms.monitor');
    const { code } = parse(z.object({ code: roomCodeSchema }), req.params);
    const room = await rooms.get(code);
    await room.close('expired');
    await audit(db, actor.id, 'room.close', code);
    return reply.status(204).send();
  });

  // ── Catalog ───────────────────────────────────────────────────────────────
  const localized = z.object({ en: text(300), fa: text(300) });
  app.get('/api/admin/catalog', async (req) => {
    requirePermission(req, 'content.read');
    const [categories, games, localizations] = await Promise.all([
      db.select().from(t.categories).orderBy(asc(t.categories.sortOrder)),
      db.select().from(t.games).orderBy(asc(t.games.sortOrder)),
      db.select().from(t.gameLocalizations),
    ]);
    return {
      categories,
      games: games.map((g) => ({
        ...g,
        implemented: Boolean(getGame(g.id)),
        localizations: localizations.filter((l) => l.gameId === g.id),
      })),
    };
  });
  app.patch('/api/admin/categories/:id', async (req, reply) => {
    const actor = requirePermission(req, 'content.write');
    const { id } = parse(z.object({ id: z.enum(CATEGORY_IDS) }), req.params);
    const body = parse(
      z
        .object({
          name: localized,
          description: localized,
          visible: z.boolean(),
          sortOrder: z.number().int().min(0).max(999),
        })
        .partial(),
      req.body,
    );
    if (!Object.keys(body).length) throw new AppError('VALIDATION');
    await db.transaction(async (tx) => {
      await tx.update(t.categories).set(body).where(eq(t.categories.id, id));
      await audit(tx, actor.id, 'category.update', id, { fields: Object.keys(body) });
    });
    return reply.status(204).send();
  });
  /** Registers an idea as a draft. It stays unpublishable until the engine implements it. */
  app.post('/api/admin/games', async (req, reply) => {
    const actor = requirePermission(req, 'content.write');
    const body = parse(
      z.object({
        id: z
          .string()
          .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
          .max(60),
        categoryId: z.enum(CATEGORY_IDS),
        name: localized,
      }),
      req.body,
    );
    await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(t.games)
        .values({ id: body.id, categoryId: body.categoryId, sortOrder: 999 })
        .onConflictDoNothing()
        .returning();
      if (!row) throw new AppError('CONFLICT', 409);
      await tx
        .insert(t.gameLocalizations)
        .values(
          LOCALES.map((locale) => ({
            gameId: body.id,
            locale,
            name: body.name[locale],
            tagline: '',
            rules: [],
            scoring: '',
          })),
        );
      await audit(tx, actor.id, 'game.create', body.id);
    });
    return reply.status(201).send({ id: body.id });
  });
  app.patch('/api/admin/games/:id', async (req, reply) => {
    const actor = requirePermission(req, 'content.write');
    const { id } = parse(z.object({ id: z.string().max(60) }), req.params);
    const body = parse(
      z
        .object({
          status: contentStatusSchema,
          featured: z.boolean(),
          sortOrder: z.number().int().min(0).max(999),
          localization: z.object({
            locale: z.enum(LOCALES),
            name: text(60),
            tagline: text(160),
            rules: z.array(text(300)).min(1).max(12),
            scoring: text(400),
          }),
        })
        .partial(),
      req.body,
    );
    const { localization, ...fields } = body;
    await db.transaction(async (tx) => {
      const [game] = await tx.select().from(t.games).where(eq(t.games.id, id)).for('update');
      if (!game) throw new AppError('NOT_FOUND', 404);
      if (body.status) {
        checkStatus(game.status, body.status);
        // The engine registry has the last word: no implementation, no publishing.
        if (body.status === 'published' && !getGame(id)) throw new AppError('GAME_UNAVAILABLE', 409);
      }
      if (Object.keys(fields).length) await tx.update(t.games).set(fields).where(eq(t.games.id, id));
      if (localization) {
        const { locale, ...copy } = localization;
        await tx
          .update(t.gameLocalizations)
          .set(copy)
          .where(and(eq(t.gameLocalizations.gameId, id), eq(t.gameLocalizations.locale, locale)));
      }
      await audit(tx, actor.id, 'game.update', id, {
        fields: Object.keys(body),
        ...(body.status && { from: game.status, to: body.status }),
      });
    });
    await content.refresh();
    return reply.status(204).send();
  });

  /** Packs that belong to players are private to them and out of reach here. */
  const shared = (id: string) => and(eq(t.questionPacks.id, id), isNull(t.questionPacks.ownerId));

  // ── Question packs ────────────────────────────────────────────────────────
  app.get('/api/admin/packs', async (req) => {
    requirePermission(req, 'content.read');
    const items = await db
      .select({
        id: t.questionPacks.id,
        slug: t.questionPacks.slug,
        kind: t.questionPacks.kind,
        locale: t.questionPacks.locale,
        name: t.questionPacks.name,
        minAge: t.questionPacks.minAge,
        status: t.questionPacks.status,
        questions: sql<number>`(select count(*)::int from ${t.questions} q where q.pack_id = ${t.questionPacks}.id and q.deleted_at is null)`,
      })
      .from(t.questionPacks)
      .where(isNull(t.questionPacks.ownerId))
      .orderBy(t.questionPacks.kind, t.questionPacks.locale, t.questionPacks.name);
    return { items };
  });
  app.post('/api/admin/packs', async (req, reply) => {
    const actor = requirePermission(req, 'content.write');
    const body = parse(packInputSchema, req.body);
    const [row] = await db
      .insert(t.questionPacks)
      .values({ ...body, slug: `custom-${randomToken(8)}`, createdBy: actor.id })
      .returning({ id: t.questionPacks.id });
    await audit(db, actor.id, 'pack.create', row!.id, { kind: body.kind, locale: body.locale });
    return reply.status(201).send(row);
  });
  app.patch('/api/admin/packs/:id', async (req, reply) => {
    const actor = requirePermission(req, 'content.write');
    const id = uuidParam(req);
    const body = parse(
      z.object({ name: text(80), status: contentStatusSchema, minAge: z.number().int().min(4).max(18) }).partial(),
      req.body,
    );
    await db.transaction(async (tx) => {
      const [pack] = await tx.select().from(t.questionPacks).where(shared(id)).for('update');
      if (!pack) throw new AppError('NOT_FOUND', 404);
      if (body.status) checkStatus(pack.status, body.status);
      await tx.update(t.questionPacks).set(body).where(eq(t.questionPacks.id, id));
      await audit(tx, actor.id, 'pack.update', id, body);
    });
    await content.refresh();
    return reply.status(204).send();
  });
  app.get('/api/admin/packs/:id/questions', async (req) => {
    requirePermission(req, 'content.read');
    const id = uuidParam(req);
    const q = parse(pageQuery, req.query);
    const [pack] = await db.select({ id: t.questionPacks.id }).from(t.questionPacks).where(shared(id));
    if (!pack) throw new AppError('NOT_FOUND', 404);
    const where = and(
      eq(t.questions.packId, id),
      isNull(t.questions.deletedAt),
      q.q ? ilike(t.questions.text, like(q.q)) : undefined,
    );
    const [items, [total]] = await Promise.all([
      db
        .select()
        .from(t.questions)
        .where(where)
        .orderBy(t.questions.createdAt, t.questions.id)
        .limit(page(q).limit)
        .offset(page(q).offset),
      db.select({ n: count() }).from(t.questions).where(where),
    ]);
    const options = items.length
      ? await db
          .select()
          .from(t.questionOptions)
          .where(
            inArray(
              t.questionOptions.questionId,
              items.map((i) => i.id),
            ),
          )
          .orderBy(t.questionOptions.position)
      : [];
    return {
      items: items.map((i) => ({ ...i, options: options.filter((o) => o.questionId === i.id).map((o) => o.text) })),
      total: total!.n,
      pageSize: PAGE_SIZE,
    };
  });
  app.post('/api/admin/packs/:id/questions', async (req, reply) => {
    const actor = requirePermission(req, 'content.write');
    const packId = uuidParam(req);
    const { options, ...item } = parse(contentItemInputSchema, req.body);
    const id = `q-${randomToken(12)}`;
    await db.transaction(async (tx) => {
      const [pack] = await tx.select().from(t.questionPacks).where(shared(packId));
      if (!pack) throw new AppError('NOT_FOUND', 404);
      if (pack.kind === 'trivia' && !item.answers.length) throw new AppError('VALIDATION', 400, { field: 'answers' });
      if (pack.kind === 'dilemma' && options.length !== 2) throw new AppError('VALIDATION', 400, { field: 'options' });
      await tx.insert(t.questions).values({ id, packId, ...item });
      if (options.length)
        await tx
          .insert(t.questionOptions)
          .values(options.map((o, position) => ({ questionId: id, position, text: o })));
      await audit(tx, actor.id, 'question.create', id);
    });
    await content.refresh();
    return reply.status(201).send({ id });
  });
  app.delete('/api/admin/questions/:id', async (req, reply) => {
    const actor = requirePermission(req, 'content.write');
    const { id } = parse(z.object({ id: z.string().max(64) }), req.params);
    const bank = db.select({ id: t.questionPacks.id }).from(t.questionPacks).where(isNull(t.questionPacks.ownerId));
    const gone = await db
      .update(t.questions)
      .set({ deletedAt: new Date() })
      .where(and(eq(t.questions.id, id), inArray(t.questions.packId, bank)))
      .returning({ id: t.questions.id });
    if (!gone.length) throw new AppError('NOT_FOUND', 404);
    await audit(db, actor.id, 'question.delete', id);
    await content.refresh();
    return reply.status(204).send();
  });

  // ── Operations ────────────────────────────────────────────────────────────
  app.get('/api/admin/flags', async (req) => {
    requirePermission(req, 'health.read');
    return {
      items: await db
        .select({ key: t.featureFlags.key, enabled: t.featureFlags.enabled, description: t.featureFlags.description })
        .from(t.featureFlags)
        .orderBy(t.featureFlags.key),
    };
  });
  app.put('/api/admin/flags/:key', async (req, reply) => {
    const actor = requirePermission(req, 'flags.manage');
    const { key } = parse(z.object({ key: z.string().max(40) }), req.params);
    const { enabled } = parse(z.object({ enabled: z.boolean() }), req.body);
    const [row] = await db
      .update(t.featureFlags)
      .set({ enabled, updatedBy: actor.id })
      .where(eq(t.featureFlags.key, key))
      .returning();
    if (!row) throw new AppError('NOT_FOUND', 404);
    await audit(db, actor.id, 'flag.update', key, { enabled });
    await content.refresh();
    return reply.status(204).send();
  });
  app.get('/api/admin/audit', async (req) => {
    requirePermission(req, 'audit.read');
    const q = parse(pageQuery, req.query);
    const where: SQL | undefined = q.q ? ilike(t.auditLogs.action, like(q.q)) : undefined;
    const [items, [total]] = await Promise.all([
      db
        .select({
          id: t.auditLogs.id,
          action: t.auditLogs.action,
          target: t.auditLogs.target,
          details: t.auditLogs.details,
          createdAt: t.auditLogs.createdAt,
          actor: t.userProfiles.displayName,
        })
        .from(t.auditLogs)
        .leftJoin(t.userProfiles, eq(t.userProfiles.userId, t.auditLogs.actorId))
        .where(where)
        .orderBy(desc(t.auditLogs.id))
        .limit(PAGE_SIZE)
        .offset((q.page - 1) * PAGE_SIZE),
      db.select({ n: count() }).from(t.auditLogs).where(where),
    ]);
    return { items, total: total!.n, pageSize: PAGE_SIZE };
  });
}
