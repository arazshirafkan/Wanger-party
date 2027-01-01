import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AppError,
  containsBlockedText,
  myPackItemSchema,
  myPackSchema,
  PACK_LIMITS,
  text,
  type ContentKind,
  type MyPackItem,
} from '@wanger/shared';
import { schema, type Db } from '@wanger/database';
import type { ContentItem } from '@wanger/game-engine';
import type { Services } from '../services.ts';
import { randomToken } from '../lib/crypto.ts';
import { parse, requireAccount, uuidParam } from '../lib/http.ts';

const t = schema;

/** Turns what a player typed into a full content item, or refuses it. */
export function toItem(kind: ContentKind, i: MyPackItem) {
  const need = (ok: boolean, field: string) => {
    if (!ok) throw new AppError('VALIDATION', 400, { field });
  };
  const distinct = (list: string[]) => new Set(list.map((x) => x.toLowerCase())).size === list.length;
  let { answers, options } = i;
  let body = i.text;
  if (kind === 'trivia') {
    need(answers.length === 1, 'answers');
    need(options.length === 3 && distinct([answers[0]!, ...options]), 'options');
    options = [answers[0]!, ...options];
  } else if (kind === 'dilemma') {
    need(options.length === 2 && distinct(options), 'options');
    body = options.join(' / ');
    answers = [];
  } else if (kind === 'character') {
    // Clues are optional and travel in `options`.
    need(options.length <= 3, 'options');
  } else {
    need(options.length === 0, 'options');
    if (kind === 'act' || kind === 'five') answers = [];
  }
  if (containsBlockedText([body, ...answers, ...options].join('\n'))) throw new AppError('TEXT_BLOCKED');
  return { text: body, answers, options };
}

/** Every entry of the given packs, as game content. Packs that are gone are skipped. */
export async function loadOwnPacks(db: Db, ids: string[]): Promise<{ ids: string[]; items: ContentItem[] }> {
  if (!ids.length) return { ids: [], items: [] };
  const packs = await db.select().from(t.questionPacks).where(inArray(t.questionPacks.id, ids));
  const mine = packs.filter((p) => p.ownerId);
  if (!mine.length) return { ids: [], items: [] };
  const rows = await db
    .select()
    .from(t.questions)
    .where(
      and(
        inArray(
          t.questions.packId,
          mine.map((p) => p.id),
        ),
        isNull(t.questions.deletedAt),
      ),
    );
  const options = await optionsOf(
    db,
    rows.map((r) => r.id),
  );
  return {
    ids: ids.filter((id) => mine.some((p) => p.id === id)),
    items: rows.map((r) => {
      const pack = mine.find((p) => p.id === r.packId)!;
      return {
        id: r.id,
        kind: pack.kind,
        locale: pack.locale,
        category: r.category,
        difficulty: r.difficulty,
        text: r.text,
        answers: r.answers,
        explanation: r.explanation,
        options: options.get(r.id) ?? [],
      };
    }),
  };
}
async function optionsOf(db: Db, ids: string[]): Promise<Map<string, string[]>> {
  if (!ids.length) return new Map();
  const rows = await db
    .select()
    .from(t.questionOptions)
    .where(inArray(t.questionOptions.questionId, ids))
    .orderBy(asc(t.questionOptions.position));
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.questionId, [...(out.get(r.questionId) ?? []), r.text]);
  return out;
}

/** A player's own question packs: private to them and to the rooms they host. */
export function packRoutes(app: FastifyInstance, { db, rooms }: Services): void {
  const own = async (req: FastifyRequest) => {
    const user = requireAccount(req);
    const [pack] = await db
      .select()
      .from(t.questionPacks)
      .where(and(eq(t.questionPacks.id, uuidParam(req)), eq(t.questionPacks.ownerId, user.id)));
    if (!pack) throw new AppError('NOT_FOUND', 404);
    return pack;
  };
  const write = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } };

  app.get('/api/packs', async (req) => {
    const user = requireAccount(req);
    const items = await db
      .select({
        id: t.questionPacks.id,
        name: t.questionPacks.name,
        kind: t.questionPacks.kind,
        locale: t.questionPacks.locale,
        items: count(t.questions.id),
      })
      .from(t.questionPacks)
      .leftJoin(t.questions, and(eq(t.questions.packId, t.questionPacks.id), isNull(t.questions.deletedAt)))
      .where(eq(t.questionPacks.ownerId, user.id))
      .groupBy(t.questionPacks.id)
      .orderBy(t.questionPacks.createdAt);
    return { items };
  });
  app.post('/api/packs', write, async (req, reply) => {
    const user = requireAccount(req);
    const body = parse(myPackSchema, req.body);
    if (containsBlockedText(body.name)) throw new AppError('TEXT_BLOCKED');
    const [have] = await db.select({ n: count() }).from(t.questionPacks).where(eq(t.questionPacks.ownerId, user.id));
    if (have!.n >= PACK_LIMITS.packs) throw new AppError('LIMIT_REACHED', 409);
    const [row] = await db
      .insert(t.questionPacks)
      // "draft" keeps it out of the public bank; ownership is what makes it usable.
      .values({ ...body, slug: `own-${randomToken(12)}`, ownerId: user.id, status: 'draft' })
      .returning({ id: t.questionPacks.id });
    return reply.status(201).send(row);
  });
  app.get('/api/packs/:id', async (req) => {
    const pack = await own(req);
    const rows = await db
      .select()
      .from(t.questions)
      .where(and(eq(t.questions.packId, pack.id), isNull(t.questions.deletedAt)))
      .orderBy(asc(t.questions.createdAt), asc(t.questions.id));
    const options = await optionsOf(
      db,
      rows.map((r) => r.id),
    );
    return {
      id: pack.id,
      name: pack.name,
      kind: pack.kind,
      locale: pack.locale,
      items: rows.map((r) => ({ id: r.id, text: r.text, answers: r.answers, options: options.get(r.id) ?? [] })),
    };
  });
  app.patch('/api/packs/:id', write, async (req, reply) => {
    const pack = await own(req);
    const { name } = parse(z.object({ name: text(60) }), req.body);
    if (containsBlockedText(name)) throw new AppError('TEXT_BLOCKED');
    await db.update(t.questionPacks).set({ name }).where(eq(t.questionPacks.id, pack.id));
    return reply.status(204).send();
  });
  app.delete('/api/packs/:id', write, async (req, reply) => {
    const pack = await own(req);
    await db.delete(t.questionPacks).where(eq(t.questionPacks.id, pack.id));
    await rooms.refreshPack(pack.id);
    return reply.status(204).send();
  });
  app.post('/api/packs/:id/items', write, async (req, reply) => {
    const pack = await own(req);
    const { items } = parse(
      z.object({ items: z.array(myPackItemSchema).min(1).max(PACK_LIMITS.perRequest) }),
      req.body,
    );
    const ready = items.map((i) => ({ id: `q-${randomToken(12)}`, ...toItem(pack.kind, i) }));
    await db.transaction(async (tx) => {
      // The lock makes two simultaneous additions respect the limit together.
      await tx.select().from(t.questionPacks).where(eq(t.questionPacks.id, pack.id)).for('update');
      const [have] = await tx
        .select({ n: count() })
        .from(t.questions)
        .where(and(eq(t.questions.packId, pack.id), isNull(t.questions.deletedAt)));
      if (have!.n + ready.length > PACK_LIMITS.items) throw new AppError('LIMIT_REACHED', 409);
      await tx
        .insert(t.questions)
        .values(
          ready.map(({ id, text: body, answers }) => ({ id, packId: pack.id, category: 'own', text: body, answers })),
        );
      const options = ready.flatMap((r) => r.options.map((o, position) => ({ questionId: r.id, position, text: o })));
      if (options.length) await tx.insert(t.questionOptions).values(options);
    });
    await rooms.refreshPack(pack.id);
    return reply.status(201).send({ added: ready.length });
  });
  app.delete('/api/packs/:id/items/:item', write, async (req, reply) => {
    const pack = await own(req);
    const { item } = parse(z.object({ id: z.string(), item: z.string().max(64) }), req.params);
    await db.delete(t.questions).where(and(eq(t.questions.id, item), eq(t.questions.packId, pack.id)));
    await rooms.refreshPack(pack.id);
    return reply.status(204).send();
  });
}
