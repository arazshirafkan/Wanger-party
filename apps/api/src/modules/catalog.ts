import { asc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AppError, localeSchema, partyNightSchema } from '@wanger/shared';
import { schema } from '@wanger/database';
import { GAMES, getGame, planPartyNight, Rng } from '@wanger/game-engine';
import type { Services } from '../services.ts';
import { parse } from '../lib/http.ts';

const t = schema;

export function catalogRoutes(app: FastifyInstance, { db, content, env, mailer }: Services): void {
  /** What this deployment actually offers, so the interface never shows a dead button. */
  app.get('/api/config', async () => ({
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    email: mailer.available,
    registration: content.flag('registration'),
    publicRooms: content.flag('public-rooms'),
    tournaments: content.flag('tournaments'),
    partyNight: content.flag('party-night'),
    contactEmail: env.CONTACT_EMAIL ?? null,
  }));

  app.get('/api/catalog', async (req, reply) => {
    const { locale } = parse(z.object({ locale: localeSchema.default('en') }), req.query);
    const [categories, subcategories, games, texts] = await Promise.all([
      db.select().from(t.categories).where(eq(t.categories.visible, true)).orderBy(asc(t.categories.sortOrder)),
      db.select().from(t.subcategories).orderBy(asc(t.subcategories.sortOrder)),
      db.select().from(t.games).orderBy(asc(t.games.sortOrder)),
      db.select().from(t.gameLocalizations).where(eq(t.gameLocalizations.locale, locale)),
    ]);
    const visible = new Set(categories.map((c) => c.id));
    const items = games
      .filter((g) => content.isPublished(g.id) && visible.has(g.categoryId))
      .flatMap((g) => {
        const def = getGame(g.id)!;
        const text = texts.find((x) => x.gameId === g.id);
        if (!text) return [];
        return [
          {
            id: g.id,
            categoryId: g.categoryId,
            subcategoryId: g.subcategoryId,
            featured: g.featured,
            name: text.name,
            tagline: text.tagline,
            rules: text.rules,
            scoring: text.scoring,
            tags: def.tags,
            minPlayers: def.minPlayers,
            maxPlayers: def.maxPlayers,
            teams: def.teams,
            competition: def.competition,
            modes: def.modes,
            minAge: def.minAge,
            energy: def.energy,
            fields: def.fields,
            minutes: def.minutes(
              Object.fromEntries(Object.entries(def.fields).map(([k, f]) => [k, (f as { default: unknown }).default])),
              Math.max(4, def.minPlayers),
            ),
          },
        ];
      });
    void reply.header('cache-control', 'public, max-age=60');
    return {
      categories: categories.map((c) => ({
        id: c.id,
        icon: c.icon,
        name: c.name[locale],
        description: c.description[locale],
        keywords: c.keywords,
        gameCount: items.filter((g) => g.categoryId === c.id).length,
        subcategories: subcategories
          .filter((s) => s.categoryId === c.id)
          .map((s) => ({ id: s.id, name: s.name[locale] })),
      })),
      games: items,
    };
  });

  app.post('/api/party-night/plan', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    if (!content.flag('party-night')) throw new AppError('FEATURE_DISABLED', 403);
    const input = parse(partyNightSchema, req.body);
    const plan = planPartyNight(
      GAMES.filter((g) => content.isPublished(g.id)),
      input,
      new Rng(Rng.seed()),
    );
    return { games: plan, totalMinutes: plan.reduce((n, g) => n + g.minutes, 0) };
  });
}
