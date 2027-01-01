import { randomUUID } from 'node:crypto';
import type { Locale } from '@wanger/shared';
import { BUILTIN_PACKS, isDictionaryWord } from '@wanger/game-content';
import {
  GameRunner,
  getGame,
  STARTING_MS,
  type AnyGame,
  type ContentItem,
  type ContentSource,
  type EnginePlayer,
  type RngState,
} from '@wanger/game-engine';

const items = BUILTIN_PACKS.flatMap((p) => p.items);
export const testContent: ContentSource = {
  pick(q, locale, rng) {
    const pool = items.filter(
      (i: ContentItem) =>
        i.kind === q.kind &&
        i.locale === locale &&
        (!q.categories || q.categories.includes(i.category)) &&
        (!q.difficulty || i.difficulty === q.difficulty) &&
        !q.exclude?.includes(i.id),
    );
    return rng.sample(pool, q.count);
  },
  choose: (_list, ids, count, rng) => rng.sample([...ids], count),
  isWord: isDictionaryWord,
};

export const SEED: RngState = [1, 2, 3, 4];

/** Drives a runner with a fake clock. */
export class Table {
  now = 1_000_000;
  runner: GameRunner;
  constructor(
    readonly game: AnyGame,
    players: number | EnginePlayer[],
    config: Record<string, unknown> = {},
    opts: { locale?: Locale; seed?: RngState } = {},
  ) {
    const seats = Array.isArray(players)
      ? players
      : Array.from({ length: players }, (_, i) => ({
          id: `p${i + 1}`,
          name: `P${i + 1}`,
          team: game.teams === 'none' ? null : i % 2,
        }));
    this.runner = GameRunner.create({
      sessionId: 's1',
      game,
      players: seats,
      locale: opts.locale ?? 'en',
      config,
      content: testContent,
      now: this.now,
      seed: opts.seed ?? SEED,
    });
    this.advance(STARTING_MS);
  }
  static of(
    id: string,
    players: number | EnginePlayer[],
    config?: Record<string, unknown>,
    opts?: { locale?: Locale; seed?: RngState },
  ) {
    return new Table(getGame(id)!, players, config, opts);
  }
  advance(ms: number) {
    this.now += ms;
    this.runner.tick(this.now);
  }
  get ids() {
    return this.runner.players.map((p) => p.id);
  }
  snap(as: string = this.ids[0]!) {
    return this.runner.snapshotFor([as], this.now);
  }
  // Views are intentionally untyped at the protocol boundary.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  view(as: string): any {
    return this.snap(as).views[as];
  }
  /** Raw server state, for asserting on secrets that views must hide. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get state(): any {
    return this.runner.serialize().state;
  }
  act(as: string, action: Record<string, unknown>, opts: { host?: boolean; step?: number; id?: string } = {}) {
    return this.runner.act(
      {
        id: opts.id ?? randomUUID(),
        playerId: as,
        step: opts.step ?? this.state.step,
        action,
        isHost: opts.host ?? as === 'p1',
      },
      this.now,
    );
  }
}
export const codeOf = (fn: () => unknown): string | null => {
  try {
    fn();
    return null;
  } catch (e) {
    return (e as { code?: string }).code ?? String(e);
  }
};
