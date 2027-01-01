import { describe, expect, it } from 'vitest';
import { CATEGORY_IDS, CONTENT_KINDS, LOCALES, normalizeAnswer } from '@wanger/shared';
import { GAMES } from '@wanger/game-engine';
import { BUILTIN_PACKS, CATEGORIES, GAME_CATALOG, ROADMAP } from '@wanger/game-content';

describe('taxonomy', () => {
  it('has exactly 15 categories with unique ids', () => {
    expect(CATEGORIES.map((c) => c.id)).toEqual([...CATEGORY_IDS]);
    expect(new Set(CATEGORY_IDS).size).toBe(15);
  });
  it('gives every game, shipped or planned, exactly one primary category', () => {
    const all = [...GAME_CATALOG.map((g) => g.id), ...Object.values(ROADMAP).flat()];
    expect(all.filter((id, i) => all.indexOf(id) !== i)).toEqual([]);
  });
  it('keeps the catalog and the engine in agreement', () => {
    expect(GAME_CATALOG.map((g) => g.id).sort()).toEqual(GAMES.map((g) => g.id).sort());
    for (const g of GAME_CATALOG) {
      expect(g.categoryId).toBe(GAMES.find((x) => x.id === g.id)!.categoryId);
      const category = CATEGORIES.find((c) => c.id === g.categoryId)!;
      expect(category.subcategories.map((s) => s.id)).toContain(g.subcategoryId);
    }
  });
  it('has complete text in every language', () => {
    for (const locale of LOCALES) {
      for (const c of CATEGORIES) expect(c.name[locale] && c.description[locale]).toBeTruthy();
      for (const g of GAME_CATALOG) {
        const t = g.text[locale];
        expect(t.name && t.tagline && t.scoring).toBeTruthy();
        expect(t.rules).toHaveLength(g.text.en.rules.length);
      }
    }
  });
});

describe('built-in content', () => {
  it('covers every kind in every language with unique entries', () => {
    for (const locale of LOCALES)
      for (const kind of CONTENT_KINDS) {
        const pack = BUILTIN_PACKS.find((p) => p.locale === locale && p.kind === kind)!;
        expect(pack.items.length).toBeGreaterThanOrEqual(30);
        const texts = pack.items.map((i) => normalizeAnswer(i.text));
        expect(texts.filter((t, i) => texts.indexOf(t) !== i)).toEqual([]);
      }
  });
  it('has well-formed trivia: four distinct options including the answer', () => {
    for (const p of BUILTIN_PACKS.filter((x) => x.kind === 'trivia'))
      for (const q of p.items) {
        expect(new Set(q.options).size, q.text).toBe(4);
        expect(q.options).toContain(q.answers[0]);
        expect([1, 2, 3]).toContain(q.difficulty);
      }
  });
  it('gives every character three clues', () => {
    for (const p of BUILTIN_PACKS.filter((x) => x.kind === 'character'))
      for (const c of p.items) expect(c.options).toHaveLength(3);
  });
});
