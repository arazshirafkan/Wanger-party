import { z } from 'zod';
import { answersMatch, text } from '@wanger/shared';
import { bool, int, multi, type ConfigOf } from '../core/config.ts';
import {
  addScore,
  baseState,
  draw,
  enter,
  everyone,
  finish,
  inPhase,
  need,
  nextPlayer,
  plurality,
  record,
} from '../core/helpers.ts';
import { defineGame, SCREEN, type BaseState, type GameContext } from '../core/types.ts';

const TOPICS = ['history', 'science', 'arts', 'fiction', 'animals', 'jobs'] as const;
const fields = {
  topics: multi(TOPICS, ['history', 'science', 'arts', 'fiction']),
  cycles: int(3, 15, 8),
  turnSeconds: int(20, 180, 60, 10),
  clues: bool(true),
};
interface Entry {
  by: string;
  kind: 'question' | 'guess' | 'clue' | 'pass';
  text: string;
  reply: string | null;
}
interface State extends BaseState {
  characters: Record<string, { text: string; category: string; answers: string[]; clues: string[] }>;
  current: string;
  turnsTaken: Record<string, number>;
  entries: Entry[];
  votes: Record<string, string>;
  solved: string[];
  cluesUsed: Record<string, number>;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ask'), text: text(120, 2) }),
  z.object({ type: z.literal('reply'), reply: z.enum(['yes', 'no', 'maybe']) }),
  z.object({ type: z.literal('guess'), text: text(60) }),
  z.object({ type: z.literal('clue') }),
  z.object({ type: z.literal('pass') }),
]);

export const whoAmI = defineGame({
  id: 'who-am-i',
  version: 1,
  categoryId: 'guessing-deduction',
  tags: ['questions', 'characters', 'party', 'family'],
  minPlayers: 2,
  maxPlayers: 12,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 2,
  fields,
  action,
  roundEndPhases: [],
  minutes: (c, n) => Math.ceil((c.cycles * 0.6 * n * 30) / 60),
  fit: (m, n) => ({ cycles: Math.min(15, Math.max(3, Math.floor((m * 60) / (n * 18)))) }),

  init(c, ctx): State {
    const base = baseState(ctx, c.cycles);
    const items = draw(ctx, { kind: 'character', categories: c.topics, count: base.order.length });
    const s: State = {
      ...base,
      // `options` carries the clue list for character items.
      characters: Object.fromEntries(
        base.order.map((id, i) => {
          const it = items[i % items.length]!;
          return [id, { text: it.text, category: it.category, answers: [it.text, ...it.answers], clues: it.options }];
        }),
      ),
      current: base.order[0]!,
      turnsTaken: {},
      entries: [],
      votes: {},
      solved: [],
      cluesUsed: {},
    };
    enter(s, 'turn', c.turnSeconds, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    if (a.type === 'reply') {
      inPhase(s, 'answering');
      need(me !== s.current, 'NOT_YOUR_TURN');
      need(!(me in s.votes), 'ALREADY_SUBMITTED');
      s.votes[me] = a.reply;
      if (everyone(s, s.votes, others(s))) settle(s, c, ctx);
      return;
    }
    inPhase(s, 'turn');
    need(me === s.current, 'NOT_YOUR_TURN');
    const mine = s.characters[me]!;
    switch (a.type) {
      case 'ask':
        s.entries.push({ by: me, kind: 'question', text: a.text, reply: null });
        s.votes = {};
        return enter(s, 'answering', 30, ctx);
      case 'guess': {
        const hit = answersMatch(a.text, mine.answers);
        s.entries.push({ by: me, kind: 'guess', text: a.text, reply: hit ? 'correct' : 'wrong' });
        if (hit) {
          const left = Math.max(0, c.cycles - (s.turnsTaken[me] ?? 0));
          addScore(s, me, Math.max(5, 20 + left * 5 - (s.cluesUsed[me] ?? 0) * 5));
          s.solved.push(me);
          record(s, { player: me, character: mine.text });
        }
        return advance(s, c, ctx);
      }
      case 'clue': {
        const used = s.cluesUsed[me] ?? 0;
        need(c.clues && used < mine.clues.length, 'LIMIT_REACHED');
        s.cluesUsed[me] = used + 1;
        s.entries.push({ by: me, kind: 'clue', text: mine.clues[used]!, reply: null });
        return advance(s, c, ctx);
      }
      case 'pass':
        s.entries.push({ by: me, kind: 'pass', text: '', reply: null });
        return advance(s, c, ctx);
    }
  },

  timeout(s, c, ctx) {
    if (s.phase === 'answering') settle(s, c, ctx);
    else advance(s, c, ctx);
  },
  leave(s, id, c, ctx) {
    if (s.order.every((x) => s.solved.includes(x))) return end(s);
    if (id === s.current) {
      s.current = nextPlayer(s.order, null, (x) => !s.solved.includes(x))!;
      enter(s, 'turn', c.turnSeconds, ctx);
    } else if (s.phase === 'answering' && everyone(s, s.votes, others(s))) settle(s, c, ctx);
  },
  pending(s) {
    if (s.phase === 'turn') return [s.current];
    return s.phase === 'answering' ? others(s).filter((id) => !(id in s.votes)) : [];
  },

  view(s, me, c) {
    const final = s.phase === 'final';
    return {
      current: s.current,
      // Your own character is never included until you solve it.
      characters: Object.fromEntries(
        Object.entries(s.characters).map(([id, ch]) => [
          id,
          // A shared screen is visible to everyone, so it can only show characters that are out.
          (id === me || me === SCREEN) && !s.solved.includes(id) && !final
            ? null
            : { text: ch.text, category: ch.category },
        ]),
      ),
      entries: s.entries.slice(-50),
      myVote: s.votes[me] ?? null,
      voted: Object.keys(s.votes),
      solved: s.solved,
      cluesLeft: c.clues && me in s.characters ? s.characters[me]!.clues.length - (s.cluesUsed[me] ?? 0) : 0,
      turnsLeft: c.cycles - (s.turnsTaken[me] ?? 0),
    };
  },
});
type Config = ConfigOf<typeof fields>;

const others = (s: State) => s.order.filter((id) => id !== s.current);
function settle(s: State, c: Config, ctx: GameContext) {
  s.entries.at(-1)!.reply = plurality(s.votes) ?? 'maybe';
  advance(s, c, ctx);
}
function advance(s: State, c: Config, ctx: GameContext) {
  s.turnsTaken[s.current] = (s.turnsTaken[s.current] ?? 0) + 1;
  const canPlay = (id: string) => !s.solved.includes(id) && (s.turnsTaken[id] ?? 0) < c.cycles;
  const next = nextPlayer(s.order, s.current, canPlay);
  if (!next) return end(s);
  s.current = next;
  s.round = Math.min(c.cycles, (s.turnsTaken[next] ?? 0) + 1);
  enter(s, 'turn', c.turnSeconds, ctx);
}
function end(s: State) {
  record(s, { characters: Object.fromEntries(Object.entries(s.characters).map(([id, x]) => [id, x.text])) });
  finish(s);
}
