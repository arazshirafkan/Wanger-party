import { z } from 'zod';
import { text } from '@wanger/shared';
import { int, type ConfigOf } from '../core/config.ts';
import { addScore, baseState, enter, everyone, finish, inPhase, need, record } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

const fields = { rounds: int(1, 3, 1), writeSeconds: int(60, 420, 180, 30), voteSeconds: int(15, 120, 45, 5) };
interface State extends BaseState {
  /** Shuffled per player; `lie` is the index of the false one. */
  sets: Record<string, { statements: string[]; lie: number }>;
  queue: string[];
  subject: string | null;
  votes: Record<string, number>;
  gained: Record<string, number>;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('write'), truths: z.tuple([text(120, 3), text(120, 3)]), lie: text(120, 3) }),
  z.object({ type: z.literal('vote'), index: z.number().int().min(0).max(2) }),
  z.object({ type: z.literal('next') }),
]);

export const truthOrLie = defineGame({
  id: 'truth-or-lie',
  version: 1,
  categoryId: 'social-conversation',
  tags: ['bluffing', 'icebreaker', 'writing', 'get-to-know'],
  minPlayers: 3,
  maxPlayers: 12,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 10,
  energy: 1,
  fields,
  action,
  roundEndPhases: ['reveal'],
  minutes: (c, n) => Math.ceil((c.rounds * (c.writeSeconds * 0.7 + n * 40)) / 60),

  init(c, ctx): State {
    const s: State = { ...baseState(ctx, c.rounds), sets: {}, queue: [], subject: null, votes: {}, gained: {} };
    enter(s, 'writing', c.writeSeconds, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    if (a.type === 'write') {
      inPhase(s, 'writing');
      need(!(me in s.sets), 'ALREADY_SUBMITTED');
      const statements = ctx.rng.shuffle([...a.truths, a.lie]);
      need(new Set(statements).size === 3, 'INVALID_ACTION');
      s.sets[me] = { statements, lie: statements.indexOf(a.lie) };
      if (everyone(s, s.sets)) open(s, c, ctx);
    } else if (a.type === 'vote') {
      inPhase(s, 'voting');
      need(me !== s.subject, 'NOT_YOUR_TURN');
      need(!(me in s.votes), 'ALREADY_SUBMITTED');
      s.votes[me] = a.index;
      if (everyone(s, s.votes, voters(s))) reveal(s, ctx);
    } else {
      inPhase(s, 'reveal');
      need(ctx.isHost || me === s.subject, 'HOST_ONLY');
      nextSubject(s, c, ctx);
    }
  },

  timeout(s, c, ctx) {
    if (s.phase === 'writing') open(s, c, ctx);
    else if (s.phase === 'voting') reveal(s, ctx);
    else nextSubject(s, c, ctx);
  },
  leave(s, id, c, ctx) {
    s.queue = s.queue.filter((x) => x !== id);
    if (s.phase === 'writing' && everyone(s, s.sets)) open(s, c, ctx);
    else if (s.phase === 'voting' && id === s.subject) nextSubject(s, c, ctx);
    else if (s.phase === 'voting' && everyone(s, s.votes, voters(s))) reveal(s, ctx);
  },
  pending(s) {
    if (s.phase === 'writing') return s.order.filter((id) => !(id in s.sets));
    return s.phase === 'voting' ? voters(s).filter((id) => !(id in s.votes)) : [];
  },

  view(s, me) {
    const set = s.subject ? s.sets[s.subject] : undefined;
    const open = s.phase === 'reveal' || s.phase === 'final';
    return {
      submitted: Object.keys(s.sets),
      mine: s.sets[me] ?? null,
      subject: s.subject,
      statements: set?.statements ?? [],
      myVote: s.votes[me] ?? null,
      voted: Object.keys(s.votes),
      lie: open && set ? set.lie : null,
      votes: open ? s.votes : null,
      gained: open ? s.gained : {},
      left: s.queue.length,
    };
  },
});
type Config = ConfigOf<typeof fields>;

const voters = (s: State) => s.order.filter((id) => id !== s.subject);
function open(s: State, c: Config, ctx: GameContext) {
  s.queue = ctx.rng.shuffle(s.order.filter((id) => id in s.sets));
  nextSubject(s, c, ctx);
}
function nextSubject(s: State, c: Config, ctx: GameContext) {
  s.votes = {};
  s.gained = {};
  const next = s.queue.shift();
  if (next) {
    s.subject = next;
    return enter(s, 'voting', c.voteSeconds, ctx);
  }
  s.subject = null;
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  s.sets = {};
  enter(s, 'writing', c.writeSeconds, ctx);
}
function reveal(s: State, ctx: GameContext) {
  const { lie, statements } = s.sets[s.subject!]!;
  const right = Object.keys(s.votes).filter((id) => s.votes[id] === lie);
  const fooled = Object.keys(s.votes).length - right.length;
  s.gained = Object.fromEntries(right.map((id) => [id, 20]));
  if (fooled) s.gained[s.subject!] = fooled * 10;
  for (const [id, p] of Object.entries(s.gained)) addScore(s, id, p);
  record(s, { subject: s.subject, lie: statements[lie], spotted: right.length, fooled });
  enter(s, 'reveal', 20, ctx);
}
