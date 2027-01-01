import { z } from 'zod';
import { bool, choice, int, type ConfigOf } from '../core/config.ts';
import { addScore, baseState, enter, finish, inPhase, need, record } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

const fields = {
  digits: choice(['3', '4', '5'], '4'),
  symbols: int(5, 9, 6),
  repeats: bool(false),
  attempts: int(5, 12, 8),
  rounds: int(1, 5, 2),
  seconds: int(20, 180, 60, 10),
};
export interface Attempt {
  /** Null when time ran out without a guess. */
  code: string | null;
  /** Right digit in the right place. */
  exact: number;
  /** Right digit in the wrong place. */
  near: number;
}
interface State extends BaseState {
  secret: string;
  attempt: number;
  boards: Record<string, Attempt[]>;
  /** The attempt on which each player cracked the code. */
  solved: Record<string, number>;
  gained: Record<string, number>;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('guess'), code: z.string().regex(/^[1-9]{3,5}$/) }),
  z.object({ type: z.literal('next') }),
]);

export function compareCodes(secret: string, guess: string): { exact: number; near: number } {
  let exact = 0;
  const left: Record<string, number> = {};
  const rest: string[] = [];
  for (let i = 0; i < secret.length; i++) {
    if (secret[i] === guess[i]) exact++;
    else {
      left[secret[i]!] = (left[secret[i]!] ?? 0) + 1;
      rest.push(guess[i]!);
    }
  }
  let near = 0;
  for (const d of rest)
    if (left[d]) {
      left[d]--;
      near++;
    }
  return { exact, near };
}

export const codeBreaking = defineGame({
  id: 'code-breaking',
  version: 1,
  categoryId: 'logic-puzzles',
  tags: ['logic', 'numbers', 'simultaneous', 'family', 'classroom'],
  minPlayers: 1,
  maxPlayers: 12,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 8,
  energy: 1,
  fields,
  action,
  roundEndPhases: ['reveal'],
  minutes: (c) => Math.max(1, Math.ceil((c.rounds * (c.attempts * 0.75 * Math.min(40, c.seconds * 0.6) + 15)) / 60)),
  fit: (m) => ({ rounds: Math.min(5, Math.max(1, Math.round(m / 4))) }),

  init(c, ctx): State {
    const s: State = { ...baseState(ctx, c.rounds), secret: '', attempt: 1, boards: {}, solved: {}, gained: {} };
    begin(s, c, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    if (a.type === 'next') {
      inPhase(s, 'reveal');
      need(ctx.isHost, 'HOST_ONLY');
      return advance(s, c, ctx);
    }
    inPhase(s, 'guessing');
    need(waiting(s).includes(me), 'ALREADY_SUBMITTED');
    need(a.code.length === s.secret.length, 'INVALID_ACTION');
    need(
      [...a.code].every((d) => Number(d) <= c.symbols),
      'INVALID_ACTION',
    );
    if (!c.repeats) need(new Set(a.code).size === a.code.length, 'INVALID_ACTION');
    (s.boards[me] ??= []).push({ code: a.code, ...compareCodes(s.secret, a.code) });
    if (a.code === s.secret) s.solved[me] = s.attempt;
    if (!waiting(s).length) nextAttempt(s, c, ctx);
  },

  timeout(s, c, ctx) {
    if (s.phase === 'reveal') return advance(s, c, ctx);
    for (const id of waiting(s)) (s.boards[id] ??= []).push({ code: null, exact: 0, near: 0 });
    nextAttempt(s, c, ctx);
  },
  leave(s, _id, c, ctx) {
    if (!s.order.length) finish(s);
    else if (s.phase === 'guessing' && !waiting(s).length) nextAttempt(s, c, ctx);
  },
  pending: (s) => (s.phase === 'guessing' ? waiting(s) : []),

  view(s, me, c) {
    const open = s.phase !== 'guessing';
    return {
      length: s.secret.length,
      symbols: c.symbols,
      repeats: c.repeats,
      attempt: s.attempt,
      attempts: c.attempts,
      mine: s.boards[me] ?? [],
      iSolved: me in s.solved,
      // How close the others are, but never what they tried: that would be a free guess.
      others: Object.fromEntries(
        Object.entries(s.boards)
          .filter(([id]) => id !== me)
          .map(([id, rows]) => [id, rows.map((r) => ({ exact: r.exact, near: r.near }))]),
      ),
      solved: s.solved,
      secret: open ? s.secret : null,
      gained: open ? s.gained : {},
    };
  },
});
type Config = ConfigOf<typeof fields>;

const waiting = (s: State) => s.order.filter((id) => !(id in s.solved) && (s.boards[id]?.length ?? 0) < s.attempt);
function begin(s: State, c: Config, ctx: GameContext) {
  const length = Number(c.digits);
  const all = Array.from({ length: c.symbols }, (_, i) => String(i + 1));
  s.secret = (c.repeats ? Array.from({ length }, () => ctx.rng.pick(all)) : ctx.rng.sample(all, length)).join('');
  Object.assign(s, { attempt: 1, boards: {}, solved: {}, gained: {} });
  enter(s, 'guessing', c.seconds, ctx);
}
function nextAttempt(s: State, c: Config, ctx: GameContext) {
  const over = s.order.every((id) => id in s.solved);
  if (!over && s.attempt < c.attempts) {
    s.attempt++;
    return enter(s, 'guessing', c.seconds, ctx);
  }
  for (const [id, at] of Object.entries(s.solved)) {
    s.gained[id] = 20 + 10 * (c.attempts - at);
    addScore(s, id, s.gained[id]);
  }
  record(s, { code: s.secret, solved: s.solved });
  enter(s, 'reveal', 20, ctx);
}
function advance(s: State, c: Config, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  begin(s, c, ctx);
}
