import { z } from 'zod';
import { firstLetter, letterCount, normalizeAnswer, text, type Locale } from '@wanger/shared';
import { bool, choice, int, multi, texts, type ConfigOf } from '../core/config.ts';
import { addScore, baseState, enter, finish, inPhase, need, nextPlayer, record } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

/** Letters that start enough everyday words to make a fair round. */
export const ROUND_LETTERS: Record<Locale, string[]> = {
  en: [...'ABCDEFGHIJKLMNOPRSTW'],
  fa: [...'ابپتجچحخدرزسشعفقکگلمنوهی'],
};
const CATEGORIES = [
  'name',
  'surname',
  'city',
  'country',
  'animal',
  'food',
  'fruit',
  'object',
  'color',
  'job',
  'plant',
  'sport',
  'movie',
  'clothing',
] as const;

const fields = {
  rounds: int(1, 12, 3),
  seconds: int(20, 240, 75, 5),
  categories: multi(CATEGORIES, ['name', 'city', 'animal', 'food', 'object'], 2, 8),
  customCategories: texts(4, 24),
  letterMode: choice(['random', 'manual'], 'random'),
  judging: choice(['vote', 'host', 'auto'], 'vote'),
  stopWhenFirstDone: bool(true),
  uniquePoints: int(5, 30, 10, 5),
  duplicatePoints: int(0, 20, 5, 5),
};
type Answers = Record<string, string>;
interface State extends BaseState {
  letter: string;
  usedLetters: string[];
  picker: string;
  columns: string[];
  answers: Record<string, Answers>;
  done: string[];
  /** `${playerId}|${column}` → voters who reject it. */
  rejects: Record<string, string[]>;
  hostRejects: string[];
  reviewed: string[];
  lastPoints: Record<string, Record<string, number>>;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('letter'), letter: text(2) }),
  z.object({ type: z.literal('save'), answers: z.record(z.string().max(40), text(40, 0)) }),
  z.object({ type: z.literal('submit'), answers: z.record(z.string().max(40), text(40, 0)) }),
  z.object({ type: z.literal('reject'), playerId: z.string(), column: z.string().max(40) }),
  z.object({ type: z.literal('reviewed') }),
  z.object({ type: z.literal('next') }),
]);

const REVIEW_SECONDS = 60;
const key = (player: string, column: string) => `${player}|${column}`;

export const startsWith = (answer: string, letter: string) =>
  letterCount(answer) >= 2 && firstLetter(answer) === firstLetter(letter);

export const namePlace = defineGame({
  id: 'name-place-animal-thing',
  version: 1,
  categoryId: 'word-games',
  tags: ['writing', 'vocabulary', 'classic', 'family'],
  minPlayers: 2,
  maxPlayers: 12,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 2,
  fields,
  action,
  roundEndPhases: ['summary'],
  minutes: (c) => Math.ceil((c.rounds * (c.seconds + 50)) / 60),
  fit: (m) => ({ rounds: Math.min(12, Math.max(1, Math.floor((m * 60) / 125))) }),

  init(c, ctx): State {
    const s: State = {
      ...baseState(ctx, c.rounds),
      letter: '',
      usedLetters: [],
      picker: '',
      columns: [...c.categories, ...c.customCategories.map((x) => `custom:${x}`)],
      answers: {},
      done: [],
      rejects: {},
      hostRejects: [],
      reviewed: [],
      lastPoints: {},
    };
    s.picker = s.order[0]!;
    beginRound(s, c, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    switch (a.type) {
      case 'letter': {
        inPhase(s, 'letter');
        need(me === s.picker, 'NOT_YOUR_TURN');
        const letter = ROUND_LETTERS[ctx.locale].find((l) => firstLetter(l) === firstLetter(a.letter));
        need(letter && !s.usedLetters.includes(letter), 'INVALID_ACTION');
        openRound(s, letter!, c.seconds, ctx);
        return;
      }
      case 'save':
      case 'submit': {
        inPhase(s, 'writing');
        need(!s.done.includes(me), 'ALREADY_SUBMITTED');
        s.answers[me] = Object.fromEntries(s.columns.map((col) => [col, a.answers[col] ?? '']));
        if (a.type === 'save') return;
        s.done.push(me);
        if (s.order.every((id) => s.done.includes(id))) return review(s, c, ctx);
        // The first to finish calls "stop": everyone else gets a few seconds for drafts to arrive.
        if (c.stopWhenFirstDone && s.columns.every((col) => s.answers[me]![col])) {
          s.deadline = Math.min(s.deadline ?? Infinity, ctx.now + 8000);
        }
        return;
      }
      case 'reject': {
        inPhase(s, 'review');
        need(s.answers[a.playerId]?.[a.column], 'INVALID_TARGET');
        const k = key(a.playerId, a.column);
        if (c.judging === 'host') {
          need(ctx.isHost, 'HOST_ONLY');
          s.hostRejects = s.hostRejects.includes(k) ? s.hostRejects.filter((x) => x !== k) : [...s.hostRejects, k];
          return;
        }
        need(a.playerId !== me, 'INVALID_TARGET');
        const voters = s.rejects[k] ?? [];
        s.rejects[k] = voters.includes(me) ? voters.filter((x) => x !== me) : [...voters, me];
        return;
      }
      case 'reviewed':
        inPhase(s, 'review');
        if (c.judging === 'host') need(ctx.isHost, 'HOST_ONLY');
        if (!s.reviewed.includes(me)) s.reviewed.push(me);
        if (c.judging === 'host' || s.order.every((id) => s.reviewed.includes(id))) score(s, c, ctx);
        return;
      case 'next':
        inPhase(s, 'summary');
        need(ctx.isHost, 'HOST_ONLY');
        nextRound(s, c, ctx);
    }
  },

  timeout(s, c, ctx) {
    if (s.phase === 'letter') openRound(s, ctx.rng.pick(freeLetters(s, ctx)), c.seconds, ctx);
    else if (s.phase === 'writing') review(s, c, ctx);
    else if (s.phase === 'review') score(s, c, ctx);
    else nextRound(s, c, ctx);
  },

  leave(s, id, c, ctx) {
    if (s.phase === 'letter' && s.picker === id) openRound(s, ctx.rng.pick(freeLetters(s, ctx)), c.seconds, ctx);
    else if (s.phase === 'writing' && s.order.every((x) => s.done.includes(x))) review(s, c, ctx);
    else if (s.phase === 'review' && c.judging !== 'host' && s.order.every((x) => s.reviewed.includes(x)))
      score(s, c, ctx);
  },

  pending(s, c) {
    if (s.phase === 'letter') return [s.picker];
    if (s.phase === 'writing') return s.order.filter((id) => !s.done.includes(id));
    if (s.phase === 'review' && c.judging !== 'host') return s.order.filter((id) => !s.reviewed.includes(id));
    return [];
  },

  view(s, me, c) {
    const open = s.phase === 'review' || s.phase === 'summary' || s.phase === 'final';
    return {
      letter: s.letter,
      picker: s.picker,
      usedLetters: s.usedLetters,
      columns: s.columns,
      done: s.done,
      judging: c.judging,
      mine: s.answers[me] ?? {},
      answers: open ? s.answers : null,
      verdicts: open ? verdicts(s, c) : null,
      myRejects: Object.entries(s.rejects)
        .filter(([, v]) => v.includes(me))
        .map(([k]) => k),
      reviewed: s.reviewed,
      points: s.phase === 'review' ? null : s.lastPoints,
      history: s.history,
    };
  },
});
type Config = ConfigOf<typeof fields>;

const freeLetters = (s: State, ctx: GameContext) => {
  const left = ROUND_LETTERS[ctx.locale].filter((l) => !s.usedLetters.includes(l));
  return left.length ? left : ROUND_LETTERS[ctx.locale];
};
function beginRound(s: State, c: Config, ctx: GameContext) {
  if (c.letterMode === 'manual') {
    s.letter = '';
    enter(s, 'letter', 20, ctx);
  } else openRound(s, ctx.rng.pick(freeLetters(s, ctx)), c.seconds, ctx);
}
function openRound(s: State, letter: string, seconds: number, ctx: GameContext) {
  Object.assign(s, { letter, answers: {}, done: [], rejects: {}, hostRejects: [], reviewed: [], lastPoints: {} });
  s.usedLetters.push(letter);
  enter(s, 'writing', seconds, ctx);
}
function review(s: State, c: Config, ctx: GameContext) {
  if (c.judging === 'auto' || !Object.values(s.answers).some((row) => Object.values(row).some(Boolean))) {
    return score(s, c, ctx);
  }
  enter(s, 'review', REVIEW_SECONDS, ctx);
}
function verdicts(s: State, c: Config): Record<string, 'ok' | 'duplicate' | 'wrong-letter' | 'rejected' | 'empty'> {
  const out: ReturnType<typeof verdicts> = {};
  for (const col of s.columns) {
    const valid: [string, string][] = [];
    for (const [id, row] of Object.entries(s.answers)) {
      const k = key(id, col);
      const answer = row[col] ?? '';
      const voters = (s.rejects[k] ?? []).filter((v) => s.order.includes(v)).length;
      const others = s.order.filter((x) => x !== id).length;
      if (!answer) out[k] = 'empty';
      else if (!startsWith(answer, s.letter)) out[k] = 'wrong-letter';
      else if (c.judging === 'host' ? s.hostRejects.includes(k) : voters * 2 > others) out[k] = 'rejected';
      else valid.push([k, normalizeAnswer(answer)]);
    }
    for (const [k, norm] of valid) out[k] = valid.filter(([, n]) => n === norm).length > 1 ? 'duplicate' : 'ok';
  }
  return out;
}
function score(s: State, c: Config, ctx: GameContext) {
  s.lastPoints = {};
  for (const [k, verdict] of Object.entries(verdicts(s, c))) {
    const [id, ...rest] = k.split('|') as [string, ...string[]];
    const points = verdict === 'ok' ? c.uniquePoints : verdict === 'duplicate' ? c.duplicatePoints : 0;
    (s.lastPoints[id] ??= {})[rest.join('|')] = points;
    addScore(s, id, points);
  }
  record(s, {
    letter: s.letter,
    points: Object.fromEntries(
      Object.entries(s.lastPoints).map(([id, p]) => [id, Object.values(p).reduce((x, y) => x + y, 0)]),
    ),
  });
  enter(s, 'summary', 15, ctx);
}
function nextRound(s: State, c: Config, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  s.picker = nextPlayer(s.order, s.picker) ?? s.order[0]!;
  beginRound(s, c, ctx);
}
export type NamePlaceState = State;
