import { and, eq, inArray, isNull } from 'drizzle-orm';
import { schema, type Db } from '@wanger/database';
import { isDictionaryWord } from '@wanger/game-content';
import { getGame, type ContentItem, type ContentQuery } from '@wanger/game-engine';
import type { Locale } from '@wanger/shared';

/**
 * In-memory copy of published content. Games draw from it synchronously, and
 * admin changes call `refresh`. A few thousand questions fit comfortably; a much
 * larger bank would load per session instead.
 */
export class ContentService {
  private items = new Map<string, ContentItem[]>();
  private published = new Set<string>();
  private flags = new Map<string, boolean>();
  private texts = new Map<string, { name: string; tagline: string }>();

  constructor(private db: Db) {}

  async refresh(): Promise<void> {
    const {
      questions: q,
      questionPacks: p,
      questionOptions: o,
      games: g,
      featureFlags: f,
      gameLocalizations: l,
    } = schema;
    const [rows, options, games, flags, texts] = await Promise.all([
      this.db
        .select({ q, kind: p.kind, locale: p.locale, minAge: p.minAge })
        .from(q)
        .innerJoin(p, eq(q.packId, p.id))
        .where(and(eq(p.status, 'published'), isNull(p.ownerId), isNull(q.deletedAt))),
      this.db
        .select({ questionId: o.questionId, text: o.text })
        .from(o)
        .innerJoin(q, eq(o.questionId, q.id))
        .innerJoin(p, eq(q.packId, p.id))
        .where(eq(p.status, 'published'))
        .orderBy(o.questionId, o.position),
      this.db
        .select({ id: g.id })
        .from(g)
        .where(inArray(g.status, ['published'])),
      this.db.select().from(f),
      this.db.select({ gameId: l.gameId, locale: l.locale, name: l.name, tagline: l.tagline }).from(l),
    ]);
    const byQuestion = Map.groupBy(options, (x) => x.questionId);
    const all = rows.map(({ q: row, kind, locale, minAge }): ContentItem => ({
      id: row.id,
      kind,
      locale,
      minAge,
      category: row.category,
      difficulty: row.difficulty,
      text: row.text,
      answers: row.answers,
      explanation: row.explanation,
      options: (byQuestion.get(row.id) ?? []).map((x) => x.text),
    }));
    this.items = Map.groupBy(all, (i) => `${i.kind}:${i.locale}`);
    this.published = new Set(games.map((x) => x.id).filter((id) => getGame(id)));
    this.texts = new Map(texts.map((x) => [`${x.gameId}:${x.locale}`, x]));
    this.flags = new Map(flags.map((x) => [x.key, x.enabled]));
  }
  isPublished(gameId: string): boolean {
    return this.published.has(gameId);
  }
  /** Name and tagline of a published game. */
  gameText(id: string, locale: Locale) {
    return this.isPublished(id) ? this.texts.get(`${id}:${locale}`) : undefined;
  }
  flag(key: string): boolean {
    return this.flags.get(key) ?? false;
  }
  /** Everything published that fits; each room picks from it in its own way. */
  pool(query: ContentQuery, locale: Locale): ContentItem[] {
    const excluded = new Set(query.exclude);
    return (this.items.get(`${query.kind}:${locale}`) ?? []).filter(
      (i) =>
        (!query.categories || query.categories.includes(i.category)) &&
        (!query.difficulty || i.difficulty === query.difficulty) &&
        !excluded.has(i.id),
    );
  }
  isWord(word: string, locale: Locale): boolean {
    return isDictionaryWord(word, locale);
  }
}
