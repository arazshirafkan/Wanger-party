import { describe, expect, it } from 'vitest';
import { compareCodes } from '../../packages/game-engine/src/games/code-breaking.ts';
import { lineCount, linesOf } from '../../packages/game-engine/src/games/dots-and-boxes.ts';
import { codeOf, Table } from './harness.ts';

const json = (v: unknown) => JSON.stringify(v);

describe('code breaking', () => {
  it.each([
    ['1234', '1234', 4, 0],
    ['1234', '4321', 0, 4],
    ['1234', '1243', 2, 2],
    ['1234', '5678', 0, 0],
    ['1123', '1111', 2, 0],
    ['1123', '2211', 0, 3],
    ['1223', '2122', 1, 2],
  ])('marks %s against %s', (secret, guess, exact, near) => {
    expect(compareCodes(secret, guess)).toEqual({ exact, near });
  });
  const wrong = (t: Table) => (t.state.secret === '1234' ? '4321' : '1234');
  it('keeps the code and other guesses hidden, and rewards fewer guesses', () => {
    const t = Table.of('code-breaking', 2, { rounds: 1, attempts: 5 });
    const secret = t.state.secret;
    t.act('p1', { type: 'guess', code: wrong(t) });
    expect(t.state.attempt).toBe(1);
    expect(json(t.view('p2'))).not.toContain(wrong(t));
    expect(json(t.view('p1'))).not.toContain(`"${secret}"`);
    expect(t.view('p2').others.p1).toHaveLength(1);
    t.act('p2', { type: 'guess', code: secret });
    expect(t.state.attempt).toBe(2);
    expect(json(t.view('p1'))).not.toContain(`"${secret}"`);
    expect(t.snap().pending).toEqual(['p1']);
    t.act('p1', { type: 'guess', code: secret });
    expect(t.view('p1').secret).toBe(secret);
    expect(t.snap().scores).toEqual({ p2: 60, p1: 50 });
  });
  it('refuses impossible codes and counts a missed guess', () => {
    const t = Table.of('code-breaking', 1, { rounds: 1, attempts: 5, symbols: 6 });
    expect(codeOf(() => t.act('p1', { type: 'guess', code: '1123' }))).toBe('INVALID_ACTION');
    expect(codeOf(() => t.act('p1', { type: 'guess', code: '1238' }))).toBe('INVALID_ACTION');
    expect(codeOf(() => t.act('p1', { type: 'guess', code: '123' }))).toBe('INVALID_ACTION');
    for (let i = 0; i < 5; i++) t.advance(60_000);
    expect(t.state.phase).toBe('reveal');
    expect(t.view('p1').mine.every((r: { code: null }) => r.code === null)).toBe(true);
    expect(t.snap().scores).toEqual({ p1: 0 });
  });
});

describe('dots and boxes', () => {
  it('knows the lines around every box', () => {
    for (const size of [3, 4, 5, 6]) {
      const uses = new Map<number, number>();
      for (let b = 0; b < size * size; b++) for (const l of linesOf(size, b)) uses.set(l, (uses.get(l) ?? 0) + 1);
      expect(uses.size).toBe(lineCount(size));
      expect([...uses.values()].reduce((a, b) => a + b)).toBe(4 * size * size);
      expect(Math.max(...uses.values())).toBe(2);
    }
  });
  it('gives the box and another turn to whoever closes it', () => {
    const t = Table.of('dots-and-boxes', 2, { grid: '3' });
    const [a, b] = t.state.order as [string, string];
    const [top, bottom, left, right] = linesOf(3, 0);
    t.act(a, { type: 'line', line: top });
    expect(codeOf(() => t.act(a, { type: 'line', line: bottom }))).toBe('NOT_YOUR_TURN');
    expect(codeOf(() => t.act(b, { type: 'line', line: top }))).toBe('INVALID_TARGET');
    expect(codeOf(() => t.act(b, { type: 'line', line: lineCount(3) }))).toBe('INVALID_TARGET');
    t.act(b, { type: 'line', line: bottom });
    t.act(a, { type: 'line', line: left });
    t.act(b, { type: 'line', line: right });
    expect(t.state.boxes[0]).toBe(b);
    expect(t.state.current).toBe(b);
    expect(t.snap().scores[b]).toBe(1);
  });
  it('closes two boxes with one line and ends on a full board', () => {
    const t = Table.of('dots-and-boxes', 2, { grid: '3' });
    const shared = linesOf(3, 0)[3];
    for (const box of [0, 1])
      for (const line of linesOf(3, box))
        if (line !== shared && t.state.lines[line] === null) t.act(t.state.current, { type: 'line', line });
    const me = t.state.current;
    t.act(me, { type: 'line', line: shared });
    expect(t.snap().scores[me]).toBe(2);
    while (!t.runner.isOver) t.act(t.state.current, { type: 'line', line: t.state.lines.indexOf(null) });
    const total = Object.values(t.snap().scores).reduce((x, y) => x + y, 0);
    expect(total).toBe(9);
  });
  it('draws a line for an idle player and passes the turn', () => {
    const t = Table.of('dots-and-boxes', 3, { turnSeconds: 10 });
    const first = t.state.current;
    t.advance(10_000);
    expect(t.state.lines.filter(Boolean)).toHaveLength(1);
    expect(t.state.current).not.toBe(first);
  });
});

describe('haft khabis', () => {
  const C = (rank: number, suit = 0) => suit * 13 + rank - 1;
  /** Puts known cards on the table, the way a saved game would be restored. */
  const rig = (players: number, hands: number[][], top: number, config = {}) => {
    const t = Table.of('haft-khabis', players, config);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = (t.runner as any).s.state;
    const seats = s.seats as string[];
    const used = new Set([...hands.flat(), top]);
    seats.forEach((id, i) => (s.hands[id] = [...hands[i]!]));
    Object.assign(s, { pile: [top], suit: Math.floor(top / 13), current: seats[0] });
    s.deck = Array.from({ length: 52 }, (_, i) => i).filter((x) => !used.has(x));
    return { t, seats };
  };
  it('deals seven cards, shows nobody else’s, and opens with a harmless card', () => {
    for (let i = 0; i < 20; i++) {
      const t = Table.of('haft-khabis', 4, {}, { seed: [i, 1, 2, 3] });
      const v = t.view('p1');
      expect(v.hand).toHaveLength(7);
      expect(v.hands).toBeNull();
      expect(v.counts).toEqual({ p1: 7, p2: 7, p3: 7, p4: 7 });
      expect([1, 2, 7, 8, 10, 11]).not.toContain((v.top % 13) + 1);
      expect(Object.keys(v)).not.toContain('pile');
    }
  });
  it('follows suit or number and refuses the rest', () => {
    const { t, seats } = rig(
      2,
      [
        [C(5, 0), C(9, 1), C(4, 2)],
        [C(3), C(4)],
      ],
      C(9, 0),
    );
    const [a, b] = seats as [string, string];
    expect(t.view(a).playable.sort()).toEqual([C(5, 0), C(9, 1)].sort());
    expect(t.view(b).playable).toEqual([]);
    expect(codeOf(() => t.act(a, { type: 'play', card: C(4, 2) }))).toBe('CARD_DOES_NOT_FIT');
    expect(codeOf(() => t.act(a, { type: 'play', card: C(3) }))).toBe('INVALID_TARGET');
    expect(codeOf(() => t.act(b, { type: 'play', card: C(3) }))).toBe('NOT_YOUR_TURN');
    t.act(a, { type: 'play', card: C(9, 1) });
    expect(t.state).toMatchObject({ suit: 1, current: b });
  });
  it('lets sevens pile up until somebody pays', () => {
    const { t, seats } = rig(
      3,
      [
        [C(7, 0), C(3, 3)],
        [C(7, 1), C(4, 3)],
        [C(9, 1), C(5, 3)],
      ],
      C(9, 0),
    );
    const [a, b, c] = seats as [string, string, string];
    t.act(a, { type: 'play', card: C(7, 0) });
    expect(t.view(b)).toMatchObject({ penalty: 2, playable: [C(7, 1)] });
    t.act(b, { type: 'play', card: C(7, 1) });
    expect(t.view(c)).toMatchObject({ penalty: 4, playable: [] });
    t.act(c, { type: 'draw' });
    expect(t.view(c).hand).toHaveLength(6);
    expect(t.state).toMatchObject({ penalty: 0, current: a });
  });
  it('makes an eight play again, an ace skip, a ten turn round and a jack choose', () => {
    const { t, seats } = rig(
      4,
      [
        [C(8), C(1), C(3, 3)],
        [C(4, 3), C(5, 3)],
        [C(10), C(11), C(9, 3)],
        [C(6, 3), C(12, 3)],
      ],
      C(9),
    );
    const [a, b, c, d] = seats as [string, string, string, string];
    t.act(a, { type: 'play', card: C(8) });
    expect(t.state.current).toBe(a);
    t.act(a, { type: 'play', card: C(1) });
    expect(t.state.current).toBe(c);
    t.act(c, { type: 'play', card: C(10) });
    expect(t.state).toMatchObject({ current: b, direction: -1 });
    // Jacks fit on anything, but need a suit.
    Object.assign((t.runner as never as { s: { state: object } }).s.state, { current: c });
    expect(codeOf(() => t.act(c, { type: 'play', card: C(11) }))).toBe('INVALID_ACTION');
    t.act(c, { type: 'play', card: C(11), suit: 2 });
    expect(t.state).toMatchObject({ suit: 2, current: b });
    expect(d).toBeTruthy();
  });
  it('gives a card away with a two, and only the receiver learns which', () => {
    const { t, seats } = rig(3, [[C(2), C(13, 1), C(3, 3)], [C(4, 3)], [C(5, 3)]], C(9));
    const [a, b, c] = seats as [string, string, string];
    expect(codeOf(() => t.act(a, { type: 'play', card: C(2) }))).toBe('INVALID_TARGET');
    expect(codeOf(() => t.act(a, { type: 'play', card: C(2), target: a, gift: C(13, 1) }))).toBe('INVALID_TARGET');
    t.act(a, { type: 'play', card: C(2), target: c, gift: C(13, 1) });
    expect(t.view(c).hand).toContain(C(13, 1));
    expect(t.view(b).last).toEqual({ kind: 'play', player: a, card: C(2), target: c });
    expect(t.view(b).counts).toMatchObject({ [a]: 1, [c]: 2 });
  });
  it('pays the winner for the cards the others still hold', () => {
    const { t, seats } = rig(3, [[C(5)], [C(4, 3), C(3, 3)], [C(5, 3)]], C(9));
    const [a] = seats as [string];
    t.act(a, { type: 'play', card: C(5) });
    expect(t.state.phase).toBe('round-end');
    expect(t.snap().scores[a]).toBe(3);
    expect(t.view(seats[1]!).hands[seats[2]!]).toEqual([C(5, 3)]);
    t.runner.skip(t.now);
    expect(t.runner.result()).toMatchObject({ winners: [a] });
  });
  it('never loses a card, whatever happens', () => {
    const t = Table.of('haft-khabis', 6, { handSize: 9 });
    const count = () => {
      const s = t.state;
      const all = [...s.deck, ...s.pile, ...Object.values<number[]>(s.hands).flat()];
      expect(new Set(all).size).toBe(all.length);
      return all.length;
    };
    expect(count()).toBe(104);
    t.runner.leave('p3', t.now);
    for (let i = 0; i < 150; i++) {
      t.advance(30_000);
      expect(count()).toBe(104);
    }
  });
});

describe('chain story', () => {
  const write = (t: Table) => {
    for (const id of t.ids) t.act(id, { type: 'write', text: `${id} adds line ${t.state.turn}` });
  };
  it('passes every sheet on and shows only the last line', () => {
    const t = Table.of('chain-story', 3, { lines: 3 });
    const opening = t.ids.map((id) => t.view(id).sheet[0]);
    expect(new Set(opening).size).toBe(3);
    write(t);
    const now = t.ids.map((id) => t.view(id).sheet);
    for (const [i, id] of t.ids.entries()) {
      expect(now[i]).toHaveLength(1);
      expect(now[i]![0]).not.toContain(`${id} adds`);
    }
    write(t);
    write(t);
    expect(t.state.phase).toBe('reading');
    for (const story of t.state.stories) {
      expect(story).toHaveLength(4);
      // Three players, three turns: everyone touched every story once.
      expect(new Set(story.slice(1).map((l: { by: string }) => l.by)).size).toBe(3);
    }
  });
  it('hides the authors until everyone has voted, and pays for votes', () => {
    const t = Table.of('chain-story', 3, { lines: 3 });
    for (let i = 0; i < 3; i++) write(t);
    const story = t.state.stories[0] as { by: string | null }[];
    const lineOf = (id: string) => story.findIndex((l) => l.by === id);
    expect(t.view('p1').story.every((l: { by: null }) => l.by === null)).toBe(true);
    expect(codeOf(() => t.act('p1', { type: 'vote', line: lineOf('p1') }))).toBe('INVALID_TARGET');
    t.act('p1', { type: 'vote', line: lineOf('p2') });
    t.act('p2', { type: 'vote', line: lineOf('p3') });
    expect(t.view('p3').votes).toBeNull();
    t.act('p3', { type: 'vote', line: lineOf('p2') });
    expect(t.state.phase).toBe('credits');
    expect(t.snap().scores).toMatchObject({ p1: 0, p2: 20, p3: 10 });
    expect(t.view('p1').story[lineOf('p2')].by).toBe('p2');
  });
  it('keeps a line that was still being typed when time ran out', () => {
    const t = Table.of('chain-story', 2, { lines: 3 });
    t.act('p1', { type: 'save', text: 'And then the door' });
    t.advance(75_000);
    expect(t.state.turn).toBe(1);
    expect(t.view('p2').sheet).toEqual(['And then the door']);
  });
});
