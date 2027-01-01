import { z } from 'zod';
import { firstLetter, lastLetter, letterCount, normalizeAnswer, text, type Locale } from '@wanger/shared';
import { choice, int, type ConfigOf } from '../core/config.ts';
import { addScore, baseState, enter, finish, inPhase, need, nextPlayer, record } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';
import { ROUND_LETTERS } from './name-place.ts';

const fields = {
  dictionary: choice(['strict', 'open'], 'strict'),
  seconds: int(8, 60, 20),
  lives: int(1, 5, 2),
  minLength: int(2, 6, 3),
  maxWords: int(10, 200, 60, 10),
};
interface Played {
  by: string;
  word: string;
  points: number;
  struck?: boolean;
}
interface State extends BaseState {
  current: string;
  letter: string;
  words: Played[];
  used: string[];
  lives: Record<string, number>;
  eliminated: string[];
  challenges: string[];
  lastEvent: { kind: 'timeout' | 'struck'; player: string } | null;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('word'), word: text(40) }),
  z.object({ type: z.literal('challenge') }),
]);

/**
 * The letter the next word must start with. A few letters begin almost no words
 * (Persian «ژ», «ث», «ء»; English "x"), so the chain falls back to an earlier letter.
 */
export function chainLetter(word: string, locale: Locale): string {
  const usable = new Set(ROUND_LETTERS[locale].map((l) => firstLetter(l)));
  if (locale === 'en') for (const l of 'nuvyzqk') usable.add(l);
  const chars = [...word].filter((ch) => lastLetter(ch));
  for (const ch of chars.reverse()) if (usable.has(lastLetter(ch))) return lastLetter(ch);
  return lastLetter(word);
}

export const wordChain = defineGame({
  id: 'word-chain',
  version: 1,
  categoryId: 'word-games',
  tags: ['vocabulary', 'turn-based', 'quick', 'family', 'classroom'],
  minPlayers: 2,
  maxPlayers: 10,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 2,
  fields,
  action,
  roundEndPhases: [],
  minutes: (c) => Math.max(2, Math.ceil((c.maxWords * Math.min(12, c.seconds * 0.5)) / 60)),
  fit: (m) => ({ maxWords: Math.min(200, Math.max(10, Math.round((m * 6) / 10) * 10)) }),

  init(c, ctx): State {
    const base = baseState(ctx, 1);
    const s: State = {
      ...base,
      current: base.order[0]!,
      letter: firstLetter(ctx.rng.pick(ROUND_LETTERS[ctx.locale])),
      words: [],
      used: [],
      lives: Object.fromEntries(base.order.map((id) => [id, c.lives])),
      eliminated: [],
      challenges: [],
      lastEvent: null,
    };
    enter(s, 'turn', c.seconds, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    inPhase(s, 'turn');
    const me = ctx.playerId;
    need(!s.eliminated.includes(me), 'ELIMINATED');
    if (a.type === 'challenge') {
      const last = s.words.at(-1);
      need(c.dictionary === 'open' && last && !last.struck, 'INVALID_ACTION');
      need(last!.by !== me, 'INVALID_TARGET');
      need(!s.challenges.includes(me), 'ALREADY_SUBMITTED');
      s.challenges.push(me);
      const jury = alive(s).filter((id) => id !== last!.by);
      if (s.challenges.filter((id) => jury.includes(id)).length * 2 > jury.length) {
        last!.struck = true;
        addScore(s, last!.by, -last!.points);
        s.lastEvent = { kind: 'struck', player: last!.by };
        loseLife(s, last!.by, ctx);
      }
      return;
    }
    need(me === s.current, 'NOT_YOUR_TURN');
    const key = normalizeAnswer(a.word);
    need(letterCount(a.word) >= c.minLength, 'WORD_TOO_SHORT');
    need(firstLetter(a.word) === s.letter, 'WORD_WRONG_LETTER');
    need(!s.used.includes(key), 'WORD_USED');
    if (c.dictionary === 'strict') need(ctx.content.isWord(a.word, ctx.locale), 'WORD_UNKNOWN');
    const points = letterCount(a.word);
    s.words.push({ by: me, word: a.word, points });
    s.used.push(key);
    s.challenges = [];
    s.lastEvent = null;
    addScore(s, me, points);
    s.letter = chainLetter(a.word, ctx.locale);
    if (s.words.length >= c.maxWords) return end(s);
    pass(s, c, ctx);
  },

  timeout(s, c, ctx) {
    const id = s.current;
    s.lastEvent = { kind: 'timeout', player: id };
    loseLife(s, id, ctx);
    if (!s.finished) pass(s, c, ctx);
  },

  leave(s, id, c, ctx) {
    s.eliminated = s.eliminated.filter((x) => x !== id);
    if (alive(s).length < 2) end(s);
    else if (s.current === id) {
      s.current = alive(s)[0]!;
      enter(s, 'turn', c.seconds, ctx);
    }
  },

  pending: (s) => (s.phase === 'turn' ? [s.current] : []),

  view: (s, me, c) => ({
    current: s.current,
    letter: s.letter,
    words: s.words.slice(-40),
    wordCount: s.words.length,
    maxWords: c.maxWords,
    lives: s.lives,
    eliminated: s.eliminated,
    open: c.dictionary === 'open',
    minLength: c.minLength,
    challenges: s.challenges.length,
    iChallenged: s.challenges.includes(me),
    lastEvent: s.lastEvent,
  }),
});
type Config = ConfigOf<typeof fields>;

const alive = (s: State) => s.order.filter((id) => !s.eliminated.includes(id));
function loseLife(s: State, id: string, ctx: GameContext) {
  s.lives[id] = Math.max(0, s.lives[id]! - 1);
  if (s.lives[id]! > 0) return;
  s.eliminated.push(id);
  if (alive(s).length < 2) end(s);
  else if (s.current === id && s.phase === 'turn' && s.lastEvent?.kind === 'struck') {
    s.current = nextPlayer(s.order, id, (x) => !s.eliminated.includes(x))!;
    enter(s, 'turn', 20, ctx);
  }
}
function pass(s: State, c: Config, ctx: GameContext) {
  s.current = nextPlayer(s.order, s.current, (x) => !s.eliminated.includes(x))!;
  enter(s, 'turn', c.seconds, ctx);
}
function end(s: State) {
  const left = alive(s);
  if (left.length === 1) addScore(s, left[0]!, 15);
  record(s, {
    words: s.words.filter((w) => !w.struck).length,
    longest: [...s.words].sort((a, b) => b.points - a.points)[0]?.word ?? '',
  });
  finish(s);
}
