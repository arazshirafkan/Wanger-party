import { describe, expect, it } from 'vitest';
import { AppError, type Locale } from '@wanger/shared';
import { GameRunner, GAMES, Rng, SCREEN, type AnyGame } from '@wanger/game-engine';
import { Table, testContent } from './harness.ts';

type Act = Record<string, unknown>;
/** Plausible, sometimes illegal, moves. Refusals are expected; crashes and stalls are not. */
const moves: Record<string, (t: Table, me: string, r: Rng) => Act[]> = {
  'name-place-animal-thing': (t, _me, r) => {
    const v = t.state;
    const answers = Object.fromEntries(v.columns.map((c: string) => [c, `${v.letter}${r.pick(['aa', 'bb', 'nn'])}`]));
    return [
      { type: 'letter', letter: 'B' },
      { type: 'submit', answers },
      { type: 'save', answers },
      { type: 'reject', playerId: r.pick(t.ids), column: v.columns[0] },
      { type: 'reviewed' },
      { type: 'next' },
    ];
  },
  mafia: (t, _me, r) => [
    { type: 'ack' },
    { type: 'night', target: r.pick([...t.ids, 'skip']) },
    { type: 'night', target: 'skip' },
    { type: 'ready-to-vote' },
    { type: 'vote', target: r.pick([...t.ids, 'skip']) },
    { type: 'continue' },
  ],
  charades: () => [
    { type: 'begin' },
    { type: 'correct' },
    { type: 'pass' },
    { type: 'toggle', index: 0 },
    { type: 'next' },
  ],
  'twenty-questions': (t) => [
    { type: 'choose', index: 1 },
    { type: 'secret', text: 'teapot', category: 'object' },
    { type: 'ask', text: 'Is it big?' },
    { type: 'guess', text: 'spoon' },
    { type: 'guess', text: t.state.secret?.text ?? 'x' },
    { type: 'reply', reply: 'yes' },
    { type: 'judge', correct: false },
    { type: 'next' },
  ],
  'general-knowledge': (t, _m, r) => [
    { type: 'answer', text: r.pick([...t.state.options, 'nonsense']) },
    { type: 'next' },
  ],
  'word-chain': (t) => {
    const l = t.state.letter;
    const words = [
      'apple',
      'eagle',
      'elephant',
      'tiger',
      'rabbit',
      'table',
      'nest',
      'tree',
      'yellow',
      'water',
      'snake',
      'dog',
      'garden',
      'kite',
      'lemon',
      'house',
      'book',
      'chair',
      'river',
      'island',
      'mouse',
      'orange',
      'pencil',
      'friend',
      'jacket',
      'کتاب',
      'باران',
      'نان',
      'درخت',
      'تاب',
    ];
    return [
      ...words.filter((w) => w.startsWith(l)).map((word) => ({ type: 'word', word })),
      { type: 'word', word: 'zzzz' },
      { type: 'challenge' },
    ];
  },
  'guess-the-song': (t, _m, r) => [
    { type: 'load', title: 'My Song', artist: 'Me' },
    { type: 'guess', text: r.pick([...t.state.choices, t.state.song?.title ?? 'x', 'wrong']) },
    { type: 'next' },
  ],
  'sketch-guess': (t) => [
    { type: 'pick', index: 2 },
    { type: 'stroke', id: 'a', color: 1, size: 4, points: [1, 2, 3, 4] },
    { type: 'undo' },
    { type: 'clear' },
    { type: 'guess', text: 'wrong' },
    { type: 'guess', text: t.state.word?.text ?? 'x' },
    { type: 'next' },
  ],
  'who-am-i': (t, me) => [
    { type: 'ask', text: 'Am I real?' },
    { type: 'reply', reply: 'yes' },
    { type: 'guess', text: 'nobody' },
    { type: 'guess', text: t.state.characters[me].text },
    { type: 'clue' },
    { type: 'pass' },
  ],
  'would-you-rather': (_t, _m, r) => [{ type: 'vote', option: r.int(2) }, { type: 'next' }],
  'memory-cards': (t, me, r) => {
    const s = t.state;
    const b = s.boards[me] ?? s.boards.all ?? { open: [] };
    const open = b.open.length === 1 ? b.open[0] : -1;
    // Sometimes remembers the match, otherwise flips at random.
    const match = s.deck.findIndex((f: number, i: number) => i !== open && f === s.deck[open]);
    return [{ type: 'flip', card: r.int(s.deck.length) }, { type: 'flip', card: Math.max(0, match) }, { type: 'next' }];
  },
  'rock-paper-scissors': (_t, _m, r) => [{ type: 'throw', hand: r.pick(['rock', 'paper', 'scissors']) }],
  'truth-or-lie': (_t, me, r) => [
    { type: 'write', truths: [`I am ${me}`, 'I like tea'], lie: 'I can fly' },
    { type: 'vote', index: r.int(3) },
    { type: 'next' },
  ],
  'five-second-challenge': (_t, _m, r) => [
    { type: 'begin' },
    { type: 'done' },
    { type: 'answer', answers: ['a', 'b', 'c'] },
    { type: 'judge', ok: r.next() < 0.5 },
    { type: 'next' },
  ],
  'mystery-mission': (t, _m, r) => {
    const s = t.state;
    const stage = s.stages[s.round - 1];
    return [
      { type: 'begin' },
      { type: 'share', clue: r.int(8) },
      { type: 'vote', answer: stage.answer || 'bold' },
      { type: 'vote', answer: r.pick(['1234', '1', '2', 'kind']) },
      { type: 'hint' },
    ];
  },
  'code-breaking': (t, _m, r) => [
    { type: 'guess', code: t.state.secret },
    ...Array.from({ length: 6 }, () => ({ type: 'guess', code: r.sample([1, 2, 3, 4, 5, 6], 4).join('') })),
    { type: 'next' },
  ],
  'dots-and-boxes': (t, _m, r) => [{ type: 'line', line: r.int(t.state.lines.length) }],
  'haft-khabis': (t, me, r) => {
    const hand: number[] = t.state.hands[me] ?? [];
    const play = () => ({
      type: 'play',
      card: hand.length ? r.pick(hand) : 0,
      suit: r.int(4),
      target: r.pick(t.ids),
      gift: hand.length ? r.pick(hand) : 0,
    });
    return [play(), play(), play(), play(), play(), { type: 'draw' }, { type: 'pass' }, { type: 'next' }];
  },
  'chain-story': (_t, me, r) => [
    { type: 'save', text: `half a thought by ${me}` },
    { type: 'write', text: `Then ${me} went home.` },
    { type: 'vote', line: 1 + r.int(5) },
    { type: 'next' },
  ],
};
const variants: Record<string, Act[]> = {
  'name-place-animal-thing': [{}, { letterMode: 'manual', judging: 'host' }, { judging: 'auto' }],
  mafia: [
    {},
    { jester: true, revealRoles: false, doctorSelfSave: false },
    { godfather: true, sniper: true, tough: true, jester: true, mafiaCount: '2' },
  ],
  'twenty-questions': [{}, { secretFrom: 'player' }],
  'general-knowledge': [{}, { format: 'typed' }, { format: 'mixed', difficulty: 'hard', rounds: 30 }],
  'word-chain': [{}, { dictionary: 'open', lives: 1 }],
  'guess-the-song': [{}, { source: 'dj' }, { answerMode: 'typed' }],
  'sketch-guess': [{}, { teamPlay: true }],
  'memory-cards': [{}, { mode: 'race', rounds: 3 }],
  'code-breaking': [{}, { repeats: true, symbols: 9 }],
  'dots-and-boxes': [{}, { grid: '6' }],
  'haft-khabis': [{}, { rounds: 3, stackSevens: false, giftTwos: false }],
  'chain-story': [{}, { peek: 'all', words: false, lines: 3 }],
  'five-second-challenge': [{}, { answerMode: 'typed', judging: 'host' }],
};

function simulate(game: AnyGame, n: number, config: Act, r: Rng, locale: Locale) {
  const t = new Table(game, n, config, { seed: Rng.seed(), locale });
  let steps = 0;
  while (!t.runner.isOver) {
    if (++steps > 6000) throw new Error(`stalled in ${t.state.phase}`);
    const roll = r.next();
    if (roll < 0.06) t.now = Math.max(t.now, t.runner.nextWake ?? t.now);
    else if (roll < 0.08 && t.runner.status !== 'PAUSED') {
      t.runner.pause(t.now);
      t.advance(10_000);
      // A restart must be invisible to players.
      t.runner = GameRunner.restore(JSON.parse(JSON.stringify(t.runner.serialize())), game, testContent);
      t.runner.resume(t.now);
    } else if (roll < 0.083) t.runner.leave(r.pick(t.ids), t.now);
    else {
      const me = r.pick(t.ids);
      try {
        t.act(me, r.pick(moves[game.id]!(t, me, r)), { host: r.next() < 0.3 });
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
      }
    }
    t.advance(r.int(400));
    const s = t.state;
    const snap = t.runner.snapshotFor(t.ids, t.now);
    if (!t.runner.isOver) {
      // No phase may wait forever on players who walked away.
      expect(snap.deadline, `no deadline in ${s.phase}`).not.toBeNull();
      for (const id of snap.pending) expect(s.order).toContain(id);
    }
    // A shared screen is nobody: it must always be drawable, and never be waited for.
    const screen = t.runner.snapshotFor([SCREEN], t.now);
    expect(screen.pending).not.toContain(SCREEN);
    expect(JSON.stringify(screen.views[SCREEN]), `screen in ${s.phase}`).toMatch(/^\{/);
    for (const v of Object.values(s.scores)) expect(Number.isFinite(v)).toBe(true);
  }
  return t;
}

/** Each shard is its own test file so they run in parallel. */
export const fuzzShard = (shard: number, of: number) =>
  describe.each(GAMES.filter((_, i) => i % of === shard).map((g) => [g.id, g] as const))('bots play %s', (id, game) => {
    it.each(['en', 'fa'] as const)('to the end (%s)', (locale) => {
      const r = new Rng([7, 7, 7, locale.length]);
      let completed = 0;
      for (const config of variants[id] ?? [{}])
        for (let i = 0; i < 12; i++) {
          const span = Math.min(8, game.maxPlayers) - game.minPlayers + 1;
          const t = simulate(game, game.minPlayers + r.int(span), config, r, locale);
          if (t.runner.status !== 'COMPLETED') continue;
          completed++;
          const result = t.runner.result()!;
          expect(result.standings.length).toBeGreaterThan(0);
          for (const w of result.winners) expect(t.ids).toContain(w);
        }
      expect(completed).toBeGreaterThan(0);
    });
    it('ends by itself when nobody does anything', () => {
      const t = new Table(game, Math.max(2, game.minPlayers));
      for (let i = 0; i < 3000 && !t.runner.isOver; i++) t.advance(t.runner.nextWake! - t.now);
      // Either the rules reached an end, or the abandoned session expired.
      expect(['COMPLETED', 'EXPIRED']).toContain(t.runner.status);
    });
  });
