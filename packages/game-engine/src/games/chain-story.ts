import { z } from 'zod';
import { text } from '@wanger/shared';
import { bool, choice, int, type ConfigOf } from '../core/config.ts';
import { addScore, baseState, enter, everyone, finish, inPhase, need, record, tally } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';
import { OPENERS } from './story-data.ts';

const fields = {
  lines: int(3, 10, 5),
  peek: choice(['last', 'all'], 'last'),
  words: bool(true),
  writeSeconds: int(30, 240, 75, 15),
  voteSeconds: int(20, 120, 45, 5),
};
interface Line {
  text: string;
  /** Null for the opening line. */
  by: string | null;
}
interface State extends BaseState {
  /** Everyone writes at once, each on a different story, then passes it on. */
  stories: Line[][];
  seats: string[];
  /** Writing turn, from 0. */
  turn: number;
  /** One optional word per story for this turn. */
  words: string[];
  written: string[];
  drafts: Record<string, string>;
  story: number;
  votes: Record<string, number>;
  gained: Record<string, number>;
}
const MAX = 200;
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('save'), text: text(MAX, 0) }),
  z.object({ type: z.literal('write'), text: text(MAX, 3) }),
  z.object({ type: z.literal('vote'), line: z.number().int().min(1).max(12) }),
  z.object({ type: z.literal('next') }),
]);

export const chainStory = defineGame({
  id: 'chain-story',
  version: 1,
  categoryId: 'creative-storytelling',
  tags: ['writing', 'funny', 'creative', 'icebreaker', 'classroom'],
  minPlayers: 2,
  maxPlayers: 10,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 8,
  energy: 1,
  fields,
  action,
  roundEndPhases: ['credits'],
  minutes: (c, n) => Math.ceil((c.lines * c.writeSeconds * 0.7 + n * (c.voteSeconds * 0.8 + 12)) / 60),
  fit: (m, n) => ({ lines: Math.min(10, Math.max(3, Math.floor((m * 60 - n * 48) / 53))) }),

  init(c, ctx): State {
    const base = baseState(ctx, 1);
    const n = base.order.length;
    const openers = ctx.content.choose(`opener-${ctx.locale}`, OPENERS[ctx.locale], n, ctx.rng);
    const s: State = {
      ...base,
      stories: openers.map((text) => [{ text, by: null }]),
      seats: [...base.order],
      turn: 0,
      words: [],
      written: [],
      drafts: {},
      story: 0,
      votes: {},
      gained: {},
    };
    startWriting(s, c, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    switch (a.type) {
      case 'save':
      case 'write':
        inPhase(s, 'writing');
        need(!s.written.includes(me), 'ALREADY_SUBMITTED');
        s.drafts[me] = a.text;
        if (a.type === 'save') return;
        s.written.push(me);
        if (s.order.every((id) => s.written.includes(id))) passOn(s, c, ctx);
        return;
      case 'vote': {
        inPhase(s, 'reading');
        need(!(me in s.votes), 'ALREADY_SUBMITTED');
        const line = s.stories[s.story]![a.line];
        need(line?.by, 'INVALID_TARGET');
        need(line.by !== me, 'INVALID_TARGET');
        s.votes[me] = a.line;
        if (everyone(s, s.votes, voters(s))) credits(s, ctx);
        return;
      }
      case 'next':
        inPhase(s, 'credits');
        need(ctx.isHost, 'HOST_ONLY');
        nextStory(s, c, ctx);
    }
  },

  timeout(s, c, ctx) {
    if (s.phase === 'writing') passOn(s, c, ctx);
    else if (s.phase === 'reading') credits(s, ctx);
    else nextStory(s, c, ctx);
  },
  leave(s, _id, c, ctx) {
    if (s.order.length < 2) return finish(s);
    if (s.phase === 'writing' && s.order.every((id) => s.written.includes(id))) passOn(s, c, ctx);
    else if (s.phase === 'reading' && everyone(s, s.votes, voters(s))) credits(s, ctx);
  },
  pending(s) {
    if (s.phase === 'writing') return s.order.filter((id) => !s.written.includes(id));
    return s.phase === 'reading' ? voters(s).filter((id) => !(id in s.votes)) : [];
  },

  view(s, me, c) {
    const writing = s.phase === 'writing';
    const mine = writing && s.order.includes(me) ? storyOf(s, me) : -1;
    const sheet = s.stories[mine];
    const open = s.phase === 'credits' || s.phase === 'final';
    return {
      turn: s.turn + 1,
      turns: c.lines,
      written: s.written,
      peek: c.peek,
      // Only the sheet in my hands, and only as much of it as the rules allow.
      sheet: sheet ? (c.peek === 'all' ? sheet : sheet.slice(-1)).map((l) => l.text) : [],
      word: sheet ? (s.words[mine] ?? null) : null,
      draft: writing ? (s.drafts[me] ?? '') : '',
      story: writing
        ? []
        : s.stories[s.story]!.map((l) => ({ text: l.text, by: open ? l.by : null, mine: l.by === me })),
      canVote: s.phase === 'reading' && voters(s).includes(me),
      myVote: s.votes[me] ?? null,
      voted: Object.keys(s.votes),
      votes: open ? tally(Object.fromEntries(Object.entries(s.votes).map(([id, v]) => [id, String(v)]))) : null,
      gained: open ? s.gained : {},
    };
  },
});
type Config = ConfigOf<typeof fields>;

const storyOf = (s: State, id: string) => (s.seats.indexOf(id) + s.turn) % s.stories.length;
/** Anyone who has a line by somebody else to choose. */
const voters = (s: State) => {
  const by = s.stories[s.story]!.map((l) => l.by);
  return s.order.filter((id) => by.some((x) => x && x !== id));
};
function startWriting(s: State, c: Config, ctx: GameContext) {
  s.written = [];
  s.drafts = {};
  s.words = c.words
    ? ctx.content.pick({ kind: 'draw', difficulty: 1, count: s.stories.length }, ctx.locale, ctx.rng).map((w) => w.text)
    : [];
  enter(s, 'writing', c.writeSeconds, ctx);
}
function passOn(s: State, c: Config, ctx: GameContext) {
  // A line that was being typed when time ran out still counts.
  for (const id of s.order) {
    const line = s.drafts[id];
    if (line && line.length >= 3) s.stories[storyOf(s, id)]!.push({ text: line, by: id });
  }
  s.turn++;
  if (s.turn < c.lines) return startWriting(s, c, ctx);
  s.drafts = {};
  s.story = -1;
  s.round = 0;
  // From here on, a round is one story.
  s.totalRounds = s.stories.length;
  nextStory(s, c, ctx);
}
function nextStory(s: State, c: Config, ctx: GameContext) {
  s.votes = {};
  s.gained = {};
  do s.story++;
  while (s.story < s.stories.length && s.stories[s.story]!.length < 2);
  if (s.story >= s.stories.length) {
    s.story = s.stories.length - 1;
    s.round = Math.max(1, s.round);
    return finish(s);
  }
  s.round = s.story + 1;
  if (voters(s).length) return enter(s, 'reading', c.voteSeconds + s.stories[s.story]!.length * 4, ctx);
  credits(s, ctx);
}
function credits(s: State, ctx: GameContext) {
  const story = s.stories[s.story]!;
  for (const line of Object.values(s.votes)) {
    const by = story[line]!.by!;
    s.gained[by] = (s.gained[by] ?? 0) + 10;
  }
  for (const [id, p] of Object.entries(s.gained)) addScore(s, id, p);
  record(s, { story: story.map((l) => l.text), votes: Object.keys(s.votes).length });
  enter(s, 'credits', 25, ctx);
}
