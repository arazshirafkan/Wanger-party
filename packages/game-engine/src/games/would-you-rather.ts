import { z } from 'zod';
import { choice, int, texts, type ConfigOf } from '../core/config.ts';
import { addScore, baseState, draw, enter, everyone, finish, inPhase, need, record } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

const fields = {
  rounds: int(3, 25, 8),
  seconds: int(10, 90, 25, 5),
  voting: choice(['public', 'anonymous'], 'public'),
  scoring: choice(['majority', 'none'], 'majority'),
  /** Written as "first option / second option". */
  customQuestions: texts(10, 160),
};
interface State extends BaseState {
  questions: { text: string; options: string[] }[];
  votes: Record<string, number>;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('vote'), option: z.union([z.literal(0), z.literal(1)]) }),
  z.object({ type: z.literal('next') }),
]);
export function parseDilemma(line: string): string[] | null {
  const parts = line.split(/\s*[/|]\s*/).filter(Boolean);
  return parts.length === 2 ? parts : null;
}

export const wouldYouRather = defineGame({
  id: 'would-you-rather',
  version: 1,
  categoryId: 'social-conversation',
  tags: ['conversation', 'icebreaker', 'voting', 'family'],
  minPlayers: 2,
  maxPlayers: 20,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 1,
  fields,
  action,
  roundEndPhases: ['results'],
  minutes: (c) => Math.ceil((c.rounds * (c.seconds + 20)) / 60),
  fit: (m) => ({ rounds: Math.min(25, Math.max(3, Math.floor((m * 60) / 45))) }),

  init(c, ctx): State {
    const custom = c.customQuestions
      .map(parseDilemma)
      .filter((x) => x !== null)
      .map((options) => ({ text: '', options }));
    const want = Math.max(0, c.rounds - custom.length);
    const deck = want
      ? draw(ctx, { kind: 'dilemma', count: want }).map(({ text, options }) => ({ text, options }))
      : [];
    // The group's own questions first, so a game that ends early still had them.
    const questions = [...ctx.rng.shuffle(custom.slice(0, c.rounds)), ...deck];
    const s: State = { ...baseState(ctx, questions.length), questions, votes: {} };
    enter(s, 'voting', c.seconds, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    if (a.type === 'next') {
      inPhase(s, 'results');
      need(ctx.isHost, 'HOST_ONLY');
      return advance(s, c, ctx);
    }
    inPhase(s, 'voting');
    need(!(ctx.playerId in s.votes), 'ALREADY_SUBMITTED');
    s.votes[ctx.playerId] = a.option;
    if (everyone(s, s.votes)) results(s, c, ctx);
  },
  timeout(s, c, ctx) {
    if (s.phase === 'voting') results(s, c, ctx);
    else advance(s, c, ctx);
  },
  leave(s, _id, c, ctx) {
    if (s.phase === 'voting' && everyone(s, s.votes)) results(s, c, ctx);
  },
  pending: (s) => (s.phase === 'voting' ? s.order.filter((id) => !(id in s.votes)) : []),

  view(s, me, c) {
    const q = s.questions[s.round - 1]!;
    const open = s.phase !== 'voting';
    return {
      options: q.options,
      mine: s.votes[me] ?? null,
      voted: Object.keys(s.votes),
      anonymous: c.voting === 'anonymous',
      counts: open ? count(s) : null,
      votes: open && c.voting === 'public' ? s.votes : null,
    };
  },
});
type Config = ConfigOf<typeof fields>;

const count = (s: State): [number, number] => {
  const v = Object.values(s.votes);
  return [v.filter((x) => x === 0).length, v.filter((x) => x === 1).length];
};
function results(s: State, c: Config, ctx: GameContext) {
  const [a, b] = count(s);
  if (c.scoring === 'majority' && a !== b) {
    for (const [id, v] of Object.entries(s.votes)) if (v === (a > b ? 0 : 1)) addScore(s, id, 10);
  }
  record(s, { options: s.questions[s.round - 1]!.options, counts: [a, b] });
  enter(s, 'results', 20, ctx);
}
function advance(s: State, c: Config, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  s.votes = {};
  enter(s, 'voting', c.seconds, ctx);
}
