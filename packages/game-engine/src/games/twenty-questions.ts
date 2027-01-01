import { z } from 'zod';
import { answersMatch, text } from '@wanger/shared';
import { choice, int, multi, type ConfigOf } from '../core/config.ts';
import {
  addScore,
  baseState,
  draw,
  enter,
  finish,
  inPhase,
  need,
  nextPlayer,
  record,
  without,
} from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

const TOPICS = ['animal', 'object', 'food', 'place'] as const;
const fields = {
  rounds: int(1, 10, 2),
  questionLimit: int(5, 30, 20),
  secretFrom: choice(['deck', 'player'], 'deck'),
  topics: multi(TOPICS, TOPICS),
  turnSeconds: int(15, 180, 60, 5),
};
type Reply = 'yes' | 'no' | 'sometimes';
interface Entry {
  by: string;
  kind: 'question' | 'guess';
  text: string;
  reply: Reply | 'correct' | 'wrong' | null;
}
interface State extends BaseState {
  keeper: string;
  asker: string;
  options: { text: string; category: string; answers: string[] }[];
  secret: { text: string; category: string; answers: string[] } | null;
  entries: Entry[];
  used: string[];
  solvedBy: string | null;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('choose'), index: z.number().int().min(0).max(2) }),
  z.object({ type: z.literal('secret'), text: text(40, 2), category: z.enum(TOPICS) }),
  z.object({ type: z.literal('ask'), text: text(120, 2) }),
  z.object({ type: z.literal('guess'), text: text(60) }),
  z.object({ type: z.literal('reply'), reply: z.enum(['yes', 'no', 'sometimes']) }),
  z.object({ type: z.literal('judge'), correct: z.boolean() }),
  z.object({ type: z.literal('next') }),
]);

export const twentyQuestions = defineGame({
  id: 'twenty-questions',
  version: 1,
  categoryId: 'guessing-deduction',
  tags: ['questions', 'deduction', 'classic', 'family'],
  minPlayers: 2,
  maxPlayers: 12,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 1,
  fields,
  action,
  roundEndPhases: ['reveal'],
  minutes: (c) => Math.ceil((c.rounds * (c.questionLimit * 20 + 45)) / 60),
  fit: (m) => ({ rounds: Math.min(10, Math.max(1, Math.floor((m * 60) / 445))) }),

  init(c, ctx): State {
    const s: State = {
      ...baseState(ctx, c.rounds),
      keeper: '',
      asker: '',
      options: [],
      secret: null,
      entries: [],
      used: [],
      solvedBy: null,
    };
    setup(s, c, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    switch (a.type) {
      case 'choose':
        inPhase(s, 'choosing');
        need(me === s.keeper, 'NOT_YOUR_TURN');
        need(s.options[a.index], 'INVALID_TARGET');
        s.secret = s.options[a.index]!;
        return enter(s, 'asking', c.turnSeconds, ctx);
      case 'secret':
        inPhase(s, 'choosing');
        need(me === s.keeper, 'NOT_YOUR_TURN');
        need(c.secretFrom === 'player', 'INVALID_ACTION');
        s.secret = { text: a.text, category: a.category, answers: [a.text] };
        return enter(s, 'asking', c.turnSeconds, ctx);
      case 'ask':
        inPhase(s, 'asking');
        need(me === s.asker, 'NOT_YOUR_TURN');
        s.entries.push({ by: me, kind: 'question', text: a.text, reply: null });
        return enter(s, 'answering', c.turnSeconds, ctx);
      case 'guess': {
        inPhase(s, 'asking');
        need(me === s.asker, 'NOT_YOUR_TURN');
        const hit = answersMatch(a.text, [s.secret!.text, ...s.secret!.answers]);
        s.entries.push({ by: me, kind: 'guess', text: a.text, reply: hit ? 'correct' : null });
        // A near miss ("automobile" for "car") is judged by the keeper.
        return hit ? reveal(s, me, c, ctx) : enter(s, 'judging', 30, ctx);
      }
      case 'reply':
        inPhase(s, 'answering');
        need(me === s.keeper, 'NOT_YOUR_TURN');
        s.entries.at(-1)!.reply = a.reply;
        return turn(s, c, ctx);
      case 'judge':
        inPhase(s, 'judging');
        need(me === s.keeper, 'NOT_YOUR_TURN');
        s.entries.at(-1)!.reply = a.correct ? 'correct' : 'wrong';
        return a.correct ? reveal(s, s.entries.at(-1)!.by, c, ctx) : turn(s, c, ctx);
      case 'next':
        inPhase(s, 'reveal');
        need(ctx.isHost, 'HOST_ONLY');
        return nextRound(s, c, ctx);
    }
  },

  timeout(s, c, ctx) {
    switch (s.phase) {
      case 'choosing':
        s.secret = s.options[0]!;
        return enter(s, 'asking', c.turnSeconds, ctx);
      case 'asking':
        s.asker = nextAsker(s);
        return enter(s, 'asking', c.turnSeconds, ctx);
      case 'answering':
        // An unanswered question does not count against the guessers.
        s.entries.pop();
        return turn(s, c, ctx);
      case 'judging':
        s.entries.at(-1)!.reply = 'wrong';
        return turn(s, c, ctx);
      default:
        return nextRound(s, c, ctx);
    }
  },

  leave(s, id, c, ctx) {
    if (s.phase === 'reveal') return;
    if (id === s.keeper) return setup(s, c, ctx);
    if (id === s.asker) {
      if (s.entries.at(-1)?.reply === null) s.entries.pop();
      s.asker = nextAsker(s);
      enter(s, s.phase === 'choosing' ? 'choosing' : 'asking', c.turnSeconds, ctx);
    }
  },

  pending(s) {
    if (s.phase === 'asking') return [s.asker];
    return s.phase === 'reveal' || s.finished ? [] : [s.keeper];
  },

  view(s, me, c) {
    const open = s.phase === 'reveal' || s.phase === 'final';
    const isKeeper = me === s.keeper;
    return {
      keeper: s.keeper,
      asker: s.asker,
      isKeeper,
      secretFrom: c.secretFrom,
      topics: TOPICS,
      options: isKeeper && s.phase === 'choosing' ? s.options.map(({ text, category }) => ({ text, category })) : [],
      category: s.secret?.category ?? null,
      secret: (isKeeper || open) && s.secret ? s.secret.text : null,
      entries: s.entries,
      left: c.questionLimit - s.entries.length,
      solvedBy: s.solvedBy,
      history: s.history,
    };
  },
});
type Config = ConfigOf<typeof fields>;

const nextAsker = (s: State) => nextPlayer(s.order, s.asker || s.keeper, (id) => id !== s.keeper) ?? s.keeper;
function setup(s: State, c: Config, ctx: GameContext) {
  s.keeper = nextPlayer(s.order, s.keeper || null)!;
  s.asker = '';
  s.asker = nextAsker(s);
  const items = draw(ctx, { kind: 'secret', categories: c.topics, count: 3, exclude: s.used });
  s.options = items.map(({ text, category, answers }) => ({ text, category, answers }));
  s.used.push(...items.map((i) => i.id));
  Object.assign(s, { secret: null, entries: [], solvedBy: null });
  enter(s, 'choosing', 45, ctx);
}
function turn(s: State, c: Config, ctx: GameContext) {
  if (s.entries.length >= c.questionLimit) return reveal(s, null, c, ctx);
  s.asker = nextAsker(s);
  enter(s, 'asking', c.turnSeconds, ctx);
}
function reveal(s: State, winner: string | null, c: Config, ctx: GameContext) {
  s.solvedBy = winner;
  if (winner) {
    addScore(s, winner, 10 + Math.max(0, c.questionLimit - s.entries.length));
    // Everyone who asked helped narrow it down.
    for (const id of without([...new Set(s.entries.map((e) => e.by))], winner)) addScore(s, id, 2);
  } else addScore(s, s.keeper, 10);
  record(s, { secret: s.secret!.text, keeper: s.keeper, solvedBy: winner, questions: s.entries.length });
  enter(s, 'reveal', 15, ctx);
}
function nextRound(s: State, c: Config, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  setup(s, c, ctx);
}
