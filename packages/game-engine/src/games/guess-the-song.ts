import { z } from 'zod';
import { answersMatch, text, type Locale } from '@wanger/shared';
import { choice, int, type ConfigOf } from '../core/config.ts';
import {
  addScore,
  baseState,
  enter,
  everyone,
  fail,
  finish,
  inPhase,
  need,
  nextPlayer,
  record,
} from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';
import { HUMS } from './hums.ts';
import { MELODIES, type Melody } from './melodies.ts';

const fields = {
  source: choice(['melodies', 'dj'], 'melodies'),
  answerMode: choice(['choice', 'typed'], 'choice'),
  rounds: int(1, 20, 6),
  seconds: int(10, 90, 30, 5),
};
interface State extends BaseState {
  melodies: string[];
  choices: string[];
  dj: string | null;
  /** Songs suggested to the DJ. */
  ideas: string[];
  song: { title: string; artist: string; answers: string[] } | null;
  solved: Record<string, number>;
  tries: Record<string, number>;
  startedAt: number;
  gained: Record<string, number>;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('load'), title: text(60, 1), artist: text(60, 0) }),
  z.object({ type: z.literal('guess'), text: text(80) }),
  z.object({ type: z.literal('next') }),
]);
const MAX_TYPED_TRIES = 8;
const titleOf = (m: Melody, l: Locale) => m.title[l][0]!;
const byId = (id: string) => MELODIES.find((m) => m.id === id)!;

export const guessTheSong = defineGame({
  id: 'guess-the-song',
  version: 2,
  categoryId: 'music-audio',
  tags: ['music', 'listening', 'family', 'quick'],
  minPlayers: 2,
  maxPlayers: 16,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 2,
  fields,
  action,
  roundEndPhases: ['reveal'],
  minutes: (c) => Math.ceil((c.rounds * (c.seconds + 12)) / 60),
  fit: (m) => ({ rounds: Math.min(20, Math.max(1, Math.floor((m * 60) / 42))) }),

  init(c, ctx): State {
    const rounds = c.source === 'melodies' ? Math.min(c.rounds, MELODIES.length) : c.rounds;
    const s: State = {
      ...baseState(ctx, rounds),
      melodies:
        c.source === 'melodies'
          ? ctx.content.choose(
              'melody',
              MELODIES.map((m) => m.id),
              rounds,
              ctx.rng,
            )
          : [],
      choices: [],
      dj: null,
      ideas: [],
      song: null,
      solved: {},
      tries: {},
      startedAt: 0,
      gained: {},
    };
    begin(s, c, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    if (a.type === 'next') {
      inPhase(s, 'reveal');
      need(ctx.isHost || me === s.dj, 'HOST_ONLY');
      return advance(s, c, ctx);
    }
    if (a.type === 'load') {
      inPhase(s, 'loading');
      need(me === s.dj, 'NOT_YOUR_TURN');
      s.song = { title: a.title, artist: a.artist, answers: [a.title] };
      return listen(s, c, ctx);
    }
    inPhase(s, 'listening');
    need(me !== s.dj, 'NOT_YOUR_TURN');
    need(!(me in s.solved), 'ALREADY_SUBMITTED');
    const limit = s.choices.length ? 1 : MAX_TYPED_TRIES;
    need((s.tries[me] ?? 0) < limit, 'LIMIT_REACHED');
    if (s.choices.length && !s.choices.includes(a.text)) fail('INVALID_ACTION');
    s.tries[me] = (s.tries[me] ?? 0) + 1;
    if (s.choices.length ? a.text === s.song!.title : answersMatch(a.text, s.song!.answers)) s.solved[me] = ctx.now;
    if (guessers(s).every((id) => id in s.solved || (s.tries[id] ?? 0) >= limit)) reveal(s, c, ctx);
  },

  timeout(s, c, ctx) {
    if (s.phase === 'loading') advance(s, c, ctx);
    else if (s.phase === 'listening') reveal(s, c, ctx);
    else advance(s, c, ctx);
  },
  leave(s, id, c, ctx) {
    if (s.phase === 'loading' && id === s.dj) begin(s, c, ctx);
    else if (s.phase === 'listening' && (id === s.dj || everyone(s, s.solved, guessers(s)))) reveal(s, c, ctx);
  },
  pending(s) {
    if (s.phase === 'loading') return [s.dj!];
    if (s.phase !== 'listening') return [];
    const limit = s.choices.length ? 1 : MAX_TYPED_TRIES;
    return guessers(s).filter((id) => !(id in s.solved) && (s.tries[id] ?? 0) < limit);
  },

  view(s, me, c) {
    const open = s.phase === 'reveal' || s.phase === 'final';
    const melody = c.source === 'melodies' && s.phase !== 'final' ? byId(s.melodies[s.round - 1]!) : null;
    return {
      source: c.source,
      dj: s.dj,
      // Notes only. The client synthesizes them; no title or file name is sent.
      melody: melody && { tempo: melody.tempo, notes: melody.notes },
      choices: s.choices,
      ideas:
        me === s.dj && s.phase === 'loading' ? [...HUMS.fa, ...HUMS.en].filter((h) => s.ideas.includes(h.title)) : [],
      solved: Object.keys(s.solved),
      iSolved: me in s.solved,
      triesLeft: (s.choices.length ? 1 : MAX_TYPED_TRIES) - (s.tries[me] ?? 0),
      song: (open || me === s.dj) && s.song ? { title: s.song.title, artist: s.song.artist } : null,
      gained: open ? s.gained : {},
    };
  },
});
type Config = ConfigOf<typeof fields>;

const guessers = (s: State) => s.order.filter((id) => id !== s.dj);
function begin(s: State, c: Config, ctx: GameContext) {
  Object.assign(s, { song: null, solved: {}, tries: {}, gained: {}, choices: [] });
  if (c.source === 'dj') {
    s.dj = nextPlayer(s.order, s.dj)!;
    s.ideas = ctx.content.choose(
      `hum-${ctx.locale}`,
      HUMS[ctx.locale].map((h) => h.title),
      4,
      ctx.rng,
    );
    return enter(s, 'loading', 90, ctx);
  }
  const m = byId(s.melodies[s.round - 1]!);
  s.song = { title: titleOf(m, ctx.locale), artist: m.composer[ctx.locale], answers: m.title[ctx.locale] };
  if (c.answerMode === 'choice') {
    const others = ctx.rng
      .sample(
        MELODIES.filter((x) => x.id !== m.id),
        3,
      )
      .map((x) => titleOf(x, ctx.locale));
    s.choices = ctx.rng.shuffle([s.song.title, ...others]);
  }
  listen(s, c, ctx);
}
function listen(s: State, c: Config, ctx: GameContext) {
  s.startedAt = ctx.now;
  enter(s, 'listening', c.seconds, ctx);
}
function reveal(s: State, c: Config, ctx: GameContext) {
  s.gained = {};
  const total = c.seconds * 1000;
  for (const [id, at] of Object.entries(s.solved))
    s.gained[id] = 50 + Math.round(50 * Math.max(0, 1 - (at - s.startedAt) / total));
  // The DJ is rewarded for a song that some, but not all, recognise.
  const n = Object.keys(s.solved).length;
  if (s.dj && n > 0) s.gained[s.dj] = n < guessers(s).length || guessers(s).length === 1 ? 50 : 25;
  for (const [id, p] of Object.entries(s.gained)) addScore(s, id, p);
  record(s, { title: s.song!.title, artist: s.song!.artist, solved: Object.keys(s.solved) });
  enter(s, 'reveal', 10, ctx);
}
function advance(s: State, c: Config, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  begin(s, c, ctx);
}
