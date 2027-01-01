import { z } from 'zod';
import { bool, choice, int, type ConfigOf } from '../core/config.ts';
import { addScore, baseState, enter, finish, inPhase, need, nextPlayer, record } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

const PAIRS = { small: 6, medium: 8, large: 12, huge: 18 } as const;
const SIZES = ['small', 'medium', 'large', 'huge'] as const;
/** Number of distinct faces the client can draw. */
export const CARD_FACES = 24;
const fields = {
  mode: choice(['turns', 'race'], 'turns'),
  size: choice(SIZES, 'medium'),
  rounds: int(1, 5, 1),
  progression: bool(true),
  turnSeconds: int(10, 60, 25, 5),
  raceSeconds: int(60, 600, 180, 30),
};
interface Board {
  matched: number[];
  open: number[];
  moves: number;
  doneAt: number | null;
}
interface State extends BaseState {
  deck: number[];
  current: string;
  /** One shared board in "turns" mode (key "all"), one per player in "race". */
  boards: Record<string, Board>;
  owners: Record<number, string>;
  startedAt: number;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('flip'), card: z.number().int().min(0).max(63) }),
  z.object({ type: z.literal('next') }),
]);
const fresh = (): Board => ({ matched: [], open: [], moves: 0, doneAt: null });

export const memoryCards = defineGame({
  id: 'memory-cards',
  version: 1,
  categoryId: 'memory-attention',
  tags: ['memory', 'solo', 'quiet', 'family', 'kids'],
  minPlayers: 1,
  maxPlayers: 8,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 4,
  energy: 1,
  fields,
  action,
  roundEndPhases: ['round-end'],
  minutes: (c) => Math.ceil(c.rounds * (c.mode === 'race' ? (c.raceSeconds / 60) * 0.7 : PAIRS[c.size] * 0.45)),
  fit: (m) => ({ rounds: Math.min(5, Math.max(1, Math.floor(m / 4))) }),

  init(c, ctx): State {
    const s: State = { ...baseState(ctx, c.rounds), deck: [], current: '', boards: {}, owners: {}, startedAt: 0 };
    s.current = s.order[0]!;
    setup(s, c, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    if (a.type === 'next') {
      inPhase(s, 'round-end');
      need(ctx.isHost, 'HOST_ONLY');
      return advance(s, c, ctx);
    }
    inPhase(s, 'playing');
    const race = c.mode === 'race';
    if (!race) need(me === s.current, 'NOT_YOUR_TURN');
    const board = s.boards[race ? me : 'all']!;
    need(board.doneAt === null, 'ALREADY_SUBMITTED');
    // In a race the previous pair closes as soon as the next card is turned.
    if (race && board.open.length === 2) board.open = [];
    need(a.card < s.deck.length && !board.matched.includes(a.card) && !board.open.includes(a.card), 'INVALID_TARGET');
    board.open.push(a.card);
    if (board.open.length < 2) return;
    board.moves++;
    const [x, y] = board.open as [number, number];
    if (s.deck[x] === s.deck[y]) {
      board.matched.push(x, y);
      board.open = [];
      if (!race) {
        s.owners[x] = s.owners[y] = me;
        addScore(s, me, 10);
        // A match earns another go and a fresh clock.
        if (board.matched.length === s.deck.length) return endRound(s, c, ctx);
        return enter(s, 'playing', c.turnSeconds, ctx);
      }
      if (board.matched.length === s.deck.length) {
        board.doneAt = ctx.now;
        if (s.order.every((id) => s.boards[id]!.doneAt !== null)) endRound(s, c, ctx);
      }
    } else if (!race) enter(s, 'showing', 1.6, ctx);
  },

  timeout(s, c, ctx) {
    if (s.phase === 'round-end') return advance(s, c, ctx);
    if (c.mode === 'race') return endRound(s, c, ctx);
    s.boards.all!.open = [];
    s.current = nextPlayer(s.order, s.current)!;
    enter(s, 'playing', c.turnSeconds, ctx);
  },
  leave(s, id, c, ctx) {
    if (s.phase === 'round-end') return;
    if (c.mode === 'race') {
      if (s.order.every((x) => s.boards[x]!.doneAt !== null)) endRound(s, c, ctx);
    } else if (id === s.current) {
      s.boards.all!.open = [];
      s.current = s.order[0]!;
      enter(s, 'playing', c.turnSeconds, ctx);
    }
  },
  pending(s, c) {
    if (s.phase !== 'playing') return [];
    return c.mode === 'race' ? s.order.filter((id) => s.boards[id]!.doneAt === null) : [s.current];
  },

  view(s, me, c) {
    const race = c.mode === 'race';
    const board = s.boards[race ? me : 'all'] ?? fresh();
    const visible = new Set([...board.matched, ...board.open]);
    return {
      mode: c.mode,
      current: race ? null : s.current,
      // Face-down cards carry no face value at all.
      cards: s.deck.map((face, i) => ({
        face: visible.has(i) ? face : null,
        matched: board.matched.includes(i),
        owner: s.owners[i] ?? null,
      })),
      moves: board.moves,
      done: board.doneAt !== null,
      progress: race
        ? Object.fromEntries(
            s.order.map((id) => [id, { pairs: s.boards[id]!.matched.length / 2, moves: s.boards[id]!.moves }]),
          )
        : null,
      pairs: s.deck.length / 2,
    };
  },
});
type Config = ConfigOf<typeof fields>;

function setup(s: State, c: Config, ctx: GameContext) {
  const grow = c.progression ? s.round - 1 : 0;
  const size = SIZES[Math.min(SIZES.length - 1, SIZES.indexOf(c.size) + grow)]!;
  const faces = ctx.rng.sample(
    Array.from({ length: CARD_FACES }, (_, i) => i),
    PAIRS[size],
  );
  s.deck = ctx.rng.shuffle([...faces, ...faces]);
  s.owners = {};
  s.startedAt = ctx.now;
  s.boards = c.mode === 'race' ? Object.fromEntries(s.order.map((id) => [id, fresh()])) : { all: fresh() };
  enter(s, 'playing', c.mode === 'race' ? c.raceSeconds : c.turnSeconds, ctx);
}
function endRound(s: State, c: Config, ctx: GameContext) {
  if (c.mode === 'race') {
    for (const id of s.order) {
      const b = s.boards[id]!;
      let points = (b.matched.length / 2) * 10;
      if (b.doneAt !== null) {
        // Fewer moves and more time left are both worth up to 50.
        points += Math.round(50 * Math.min(1, s.deck.length / 2 / b.moves));
        points += Math.round(50 * Math.max(0, 1 - (b.doneAt - s.startedAt) / (c.raceSeconds * 1000)));
      }
      addScore(s, id, points);
    }
  }
  record(s, {
    pairs: s.deck.length / 2,
    moves: Object.fromEntries(Object.entries(s.boards).map(([k, b]) => [k, b.moves])),
  });
  enter(s, 'round-end', 10, ctx);
}
function advance(s: State, c: Config, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  s.current = nextPlayer(s.order, s.current)!;
  setup(s, c, ctx);
}
