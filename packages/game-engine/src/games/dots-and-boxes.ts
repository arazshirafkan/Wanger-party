import { z } from 'zod';
import { choice, int } from '../core/config.ts';
import { addScore, baseState, enter, finish, inPhase, need, nextPlayer, record } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

const fields = { grid: choice(['3', '4', '5', '6'], '4'), turnSeconds: int(10, 90, 25, 5) };
interface State extends BaseState {
  size: number;
  current: string;
  /** Who drew each line: first the horizontal ones row by row, then the vertical ones. */
  lines: (string | null)[];
  boxes: (string | null)[];
  last: number | null;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('line'), line: z.number().int().min(0).max(200) }),
]);

/** The four lines around a box: top, bottom, left, right. */
export function linesOf(size: number, box: number): [number, number, number, number] {
  const row = Math.floor(box / size);
  const col = box % size;
  const vertical = (size + 1) * size + row * (size + 1) + col;
  return [box, box + size, vertical, vertical + 1];
}
export const lineCount = (size: number): number => 2 * size * (size + 1);

export const dotsAndBoxes = defineGame({
  id: 'dots-and-boxes',
  version: 1,
  categoryId: 'strategy-board',
  tags: ['turn-based', 'classic', 'family', 'duel', 'classroom'],
  minPlayers: 2,
  maxPlayers: 4,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 1,
  fields,
  action,
  roundEndPhases: [],
  minutes: (c) => Math.ceil((lineCount(Number(c.grid)) * Math.min(8, c.turnSeconds)) / 60),
  fit: (m) => ({ grid: m >= 11 ? ('6' as const) : m >= 8 ? ('5' as const) : m >= 5 ? ('4' as const) : ('3' as const) }),

  init(c, ctx): State {
    const base = baseState(ctx, 1);
    const size = Number(c.grid);
    const s: State = {
      ...base,
      size,
      current: base.order[0]!,
      lines: Array<null>(lineCount(size)).fill(null),
      boxes: Array<null>(size * size).fill(null),
      last: null,
    };
    enter(s, 'turn', c.turnSeconds, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    inPhase(s, 'turn');
    need(ctx.playerId === s.current, 'NOT_YOUR_TURN');
    need(a.line < s.lines.length && s.lines[a.line] === null, 'INVALID_TARGET');
    const closed = drawLine(s, a.line);
    proceed(s, closed > 0, c.turnSeconds, ctx);
  },
  // An idle player still gets a line, so the board always fills up and the game ends.
  timeout(s, c, ctx) {
    const free = s.lines.flatMap((x, i) => (x === null ? [i] : []));
    drawLine(s, ctx.rng.pick(free));
    proceed(s, false, c.turnSeconds, ctx);
  },
  leave(s, id, c, ctx) {
    if (s.order.length < 2) end(s);
    else if (s.current === id) {
      s.current = s.order[0]!;
      enter(s, 'turn', c.turnSeconds, ctx);
    }
  },
  pending: (s) => (s.phase === 'turn' ? [s.current] : []),
  view: (s) => ({ size: s.size, current: s.current, lines: s.lines, boxes: s.boxes, last: s.last, scores: s.scores }),
});

function drawLine(s: State, line: number): number {
  const me = s.current;
  s.lines[line] = me;
  s.last = line;
  let closed = 0;
  s.boxes.forEach((owner, box) => {
    if (owner === null && linesOf(s.size, box).every((l) => s.lines[l] !== null)) {
      s.boxes[box] = me;
      closed++;
    }
  });
  addScore(s, me, closed);
  return closed;
}
function proceed(s: State, again: boolean, seconds: number, ctx: GameContext) {
  if (s.lines.every((l) => l !== null)) return end(s);
  if (!again) s.current = nextPlayer(s.order, s.current)!;
  enter(s, 'turn', seconds, ctx);
}
function end(s: State) {
  record(s, { boxes: { ...s.scores } });
  finish(s);
}
