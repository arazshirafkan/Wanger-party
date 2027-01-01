import type { ContentItem, ContentSource } from '@wanger/game-engine';
import type { ContentService } from '../lib/content.ts';
import type { StoredRoom } from './store.ts';

/** More than a long evening uses; after that the oldest entries may come back. */
const MEMORY = 3000;

/**
 * Content as one room sees it: nothing rated above the room's age, the host's
 * own packs first, and no repeats until everything else has been used.
 */
export class RoomContent implements ContentSource {
  /** Entries of the host's own packs that are switched on in this room. */
  own: ContentItem[] = [];
  /** True once something was drawn that has not been saved yet. */
  dirty = false;

  constructor(
    private bank: ContentService,
    private data: Pick<StoredRoom, 'usedContent' | 'audienceAge'>,
  ) {}

  pick: ContentSource['pick'] = (query, locale, rng) => {
    const excluded = new Set(query.exclude);
    // People who add their own questions want to see them, so topic and difficulty do not filter those out.
    const own = this.own.filter((i) => i.kind === query.kind && i.locale === locale && !excluded.has(i.id));
    const bank = this.bank.pool(query, locale).filter((i) => (i.minAge ?? 0) <= this.data.audienceAge);
    const items = this.prefer([own, bank], (i) => i.id, query.count, rng);
    this.remember(items.map((i) => i.id));
    return items;
  };
  choose: ContentSource['choose'] = (list, ids, count, rng) => {
    const key = (id: string) => `${list}:${id}`;
    const chosen = this.prefer([ids], key, count, rng);
    this.remember(chosen.map(key));
    return chosen;
  };
  isWord: ContentSource['isWord'] = (word, locale) => this.bank.isWord(word, locale);

  private prefer<T>(
    pools: readonly (readonly T[])[],
    idOf: (x: T) => string,
    count: number,
    rng: Parameters<ContentSource['pick']>[2],
  ): T[] {
    const usedAt = new Map(this.data.usedContent.map((id, i) => [id, i]));
    const out: T[] = [];
    for (const pool of pools)
      out.push(
        ...rng.sample(
          pool.filter((x) => !usedAt.has(idOf(x))),
          Math.max(0, count - out.length),
        ),
      );
    if (out.length < count) {
      const seen = pools.flat().filter((x) => usedAt.has(idOf(x)));
      // Whatever was used longest ago comes back first, and not in the order it was used.
      const oldest = seen.sort((a, b) => usedAt.get(idOf(a))! - usedAt.get(idOf(b))!).slice(0, count - out.length);
      out.push(...rng.shuffle(oldest));
    }
    return out;
  }
  private remember(ids: string[]) {
    if (!ids.length) return;
    const now = new Set(ids);
    this.data.usedContent = [...this.data.usedContent.filter((id) => !now.has(id)), ...ids].slice(-MEMORY);
    this.dirty = true;
  }
}
