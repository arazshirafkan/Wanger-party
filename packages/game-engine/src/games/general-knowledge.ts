import { z } from 'zod';
import { answersMatch, text } from '@wanger/shared';
import { bool, choice, int, multi, type ConfigOf } from '../core/config.ts';
import {
  addScore,
  baseState,
  DIFFICULTIES,
  difficultyLevel,
  draw,
  enter,
  everyone,
  finish,
  inPhase,
  need,
  record,
} from '../core/helpers.ts';
import { defineGame, type BaseState, type ContentItem, type GameContext } from '../core/types.ts';

const TOPICS = ['geography', 'history', 'science', 'nature', 'arts', 'sports', 'technology', 'everyday'] as const;
const fields = {
  rounds: int(3, 30, 10),
  seconds: int(8, 90, 20),
  format: choice(['choice', 'typed', 'mixed'], 'choice'),
  difficulty: choice(DIFFICULTIES, 'any'),
  topics: multi(TOPICS, TOPICS),
  speedBonus: bool(true),
};
interface State extends BaseState {
  questions: ContentItem[];
  options: string[];
  typed: boolean;
  answers: Record<string, { text: string; at: number }>;
  startedAt: number;
  gained: Record<string, number>;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('answer'), text: text(120) }),
  z.object({ type: z.literal('next') }),
]);

export const generalKnowledge = defineGame({
  id: 'general-knowledge',
  version: 1,
  categoryId: 'trivia-knowledge',
  tags: ['quiz', 'questions', 'solo', 'family', 'classroom'],
  minPlayers: 1,
  maxPlayers: 20,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 2,
  fields,
  action,
  roundEndPhases: ['reveal'],
  minutes: (c) => Math.ceil((c.rounds * (c.seconds + 8)) / 60),
  fit: (m) => ({ rounds: Math.min(30, Math.max(3, Math.floor((m * 60) / 28))) }),

  init(c, ctx): State {
    const questions = draw(ctx, {
      kind: 'trivia',
      categories: c.topics,
      difficulty: difficultyLevel(c.difficulty),
      count: c.rounds,
    });
    const s: State = {
      ...baseState(ctx, questions.length),
      questions,
      options: [],
      typed: false,
      answers: {},
      startedAt: 0,
      gained: {},
    };
    ask(s, c, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    if (a.type === 'next') {
      inPhase(s, 'reveal');
      need(ctx.isHost, 'HOST_ONLY');
      return advance(s, c, ctx);
    }
    inPhase(s, 'question');
    need(!(ctx.playerId in s.answers), 'ALREADY_SUBMITTED');
    if (!s.typed) need(s.options.includes(a.text), 'INVALID_ACTION');
    s.answers[ctx.playerId] = { text: a.text, at: ctx.now };
    if (everyone(s, s.answers)) reveal(s, c, ctx);
  },

  timeout(s, c, ctx) {
    if (s.phase === 'question') reveal(s, c, ctx);
    else advance(s, c, ctx);
  },
  leave(s, _id, c, ctx) {
    if (s.phase === 'question' && everyone(s, s.answers)) reveal(s, c, ctx);
  },
  pending: (s) => (s.phase === 'question' ? s.order.filter((id) => !(id in s.answers)) : []),

  view(s, me) {
    const q = s.questions[s.round - 1]!;
    const open = s.phase !== 'question';
    return {
      question: { text: q.text, category: q.category, difficulty: q.difficulty },
      typed: s.typed,
      options: s.typed ? [] : s.options,
      mine: s.answers[me]?.text ?? null,
      answered: Object.keys(s.answers),
      // The correct answer leaves the server only once nobody can use it.
      reveal: open
        ? {
            answer: q.answers[0]!,
            explanation: q.explanation,
            answers: Object.fromEntries(
              Object.entries(s.answers).map(([id, x]) => [id, { text: x.text, correct: isRight(s, x.text) }]),
            ),
            gained: s.gained,
          }
        : null,
    };
  },
});
type Config = ConfigOf<typeof fields>;

const isRight = (s: State, given: string) => {
  const q = s.questions[s.round - 1]!;
  return s.typed ? answersMatch(given, q.answers) : given === q.answers[0];
};
function ask(s: State, c: Config, ctx: GameContext) {
  const q = s.questions[s.round - 1]!;
  s.typed = q.options.length < 2 || c.format === 'typed' || (c.format === 'mixed' && ctx.rng.next() < 0.4);
  s.options = ctx.rng.shuffle(q.options);
  Object.assign(s, { answers: {}, gained: {}, startedAt: ctx.now });
  enter(s, 'question', c.seconds + (s.typed ? 10 : 0), ctx);
}
function reveal(s: State, c: Config, ctx: GameContext) {
  const q = s.questions[s.round - 1]!;
  const total = s.deadline! - s.startedAt;
  s.gained = {};
  for (const [id, a] of Object.entries(s.answers)) {
    if (!isRight(s, a.text)) continue;
    const speed = c.speedBonus ? Math.round(50 * Math.max(0, 1 - (a.at - s.startedAt) / total)) : 0;
    s.gained[id] = 50 + q.difficulty * 25 + speed;
    addScore(s, id, s.gained[id]!);
  }
  record(s, { question: q.text, answer: q.answers[0]!, correct: Object.keys(s.gained) });
  enter(s, 'reveal', 8, ctx);
}
function advance(s: State, c: Config, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  ask(s, c, ctx);
}
