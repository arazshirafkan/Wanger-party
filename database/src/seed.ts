import { sql } from 'drizzle-orm';
import { LOCALES } from '@wanger/shared';
import { GAMES } from '@wanger/game-engine';
import { BUILTIN_PACKS, CATEGORIES, GAME_CATALOG } from '@wanger/game-content';
import type { Db } from './index.ts';
import * as s from './schema.ts';

export const ACHIEVEMENTS: [string, string][] = [
  ['first-game', 'play'],
  ['first-win', 'trophy'],
  ['ten-games', 'stack'],
  ['ten-wins', 'crown'],
  ['five-games-explored', 'compass'],
  ['team-player', 'hands'],
  ['party-night', 'moon'],
];
export const FLAGS: [string, boolean, string][] = [
  ['registration', true, 'Allow new email accounts'],
  ['public-rooms', true, 'Allow rooms to be listed publicly'],
  ['tournaments', true, 'Tournament creation'],
  ['party-night', true, 'Random Party Night planner'],
];

/**
 * Safe to run on every deploy. Structure and built-in content are refreshed;
 * anything an administrator controls (visibility, status, order, edited game
 * text, flags) is only inserted, never overwritten.
 */
export async function seed(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(s.categories)
      .values(
        CATEGORIES.map((c, i) => ({
          id: c.id,
          icon: c.icon,
          name: c.name,
          description: c.description,
          keywords: c.keywords,
          sortOrder: i,
        })),
      )
      .onConflictDoNothing();
    await tx
      .insert(s.subcategories)
      .values(
        CATEGORIES.flatMap((c) =>
          c.subcategories.map((x, i) => ({ categoryId: c.id, id: x.id, name: x.name, sortOrder: i })),
        ),
      )
      .onConflictDoNothing();
    await tx
      .insert(s.games)
      .values(
        GAME_CATALOG.map((g, i) => ({
          id: g.id,
          categoryId: g.categoryId,
          subcategoryId: g.subcategoryId,
          featured: g.featured,
          status: 'published' as const,
          sortOrder: i,
        })),
      )
      .onConflictDoNothing();
    await tx
      .insert(s.gameVersions)
      .values(GAMES.map((g) => ({ gameId: g.id, version: g.version })))
      .onConflictDoNothing();
    await tx
      .insert(s.gameLocalizations)
      .values(GAME_CATALOG.flatMap((g) => LOCALES.map((locale) => ({ gameId: g.id, locale, ...g.text[locale] }))))
      .onConflictDoNothing();
    await tx
      .insert(s.achievements)
      .values(ACHIEVEMENTS.map(([id, icon], i) => ({ id, icon, sortOrder: i })))
      .onConflictDoNothing();
    await tx
      .insert(s.featureFlags)
      .values(FLAGS.map(([key, enabled, description]) => ({ key, enabled, description })))
      .onConflictDoNothing();

    for (const pack of BUILTIN_PACKS) {
      const [row] = await tx
        .insert(s.questionPacks)
        .values({
          slug: pack.slug,
          kind: pack.kind,
          locale: pack.locale,
          name: pack.name,
          minAge: pack.minAge,
          status: 'published',
        })
        .onConflictDoUpdate({ target: s.questionPacks.slug, set: { slug: pack.slug } })
        .returning({ id: s.questionPacks.id });
      await tx
        .insert(s.questions)
        .values(
          pack.items.map((q) => ({
            id: q.id,
            packId: row!.id,
            category: q.category,
            difficulty: q.difficulty,
            text: q.text,
            answers: q.answers,
            explanation: q.explanation,
          })),
        )
        .onConflictDoUpdate({
          target: s.questions.id,
          set: {
            category: sql`excluded.category`,
            difficulty: sql`excluded.difficulty`,
            text: sql`excluded.text`,
            answers: sql`excluded.answers`,
            explanation: sql`excluded.explanation`,
          },
        });
      const options = pack.items.flatMap((q) =>
        q.options.map((text, position) => ({ questionId: q.id, position, text })),
      );
      if (options.length) {
        await tx
          .insert(s.questionOptions)
          .values(options)
          .onConflictDoUpdate({
            target: [s.questionOptions.questionId, s.questionOptions.position],
            set: { text: sql`excluded.text` },
          });
      }
    }
  });
}
