import { z } from 'zod';
import { answersMatch, foldText, text, type Stroke } from '@wanger/shared';
import { bool, choice, int, type ConfigOf } from '../core/config.ts';
import {
  addScore,
  addTeamScore,
  baseState,
  DIFFICULTIES,
  difficultyLevel,
  draw,
  enter,
  finish,
  inPhase,
  need,
  record,
} from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

const fields = {
  turnsPerPlayer: int(1, 4, 1),
  seconds: int(30, 180, 80, 10),
  difficulty: choice(DIFFICULTIES, 'any'),
  teamPlay: bool(false),
};
/** Hard caps keep a hostile client from growing the in-memory canvas without bound. */
export const CANVAS_LIMITS = { strokes: 1500, points: 30_000, chunk: 128 } as const;

interface State extends BaseState {
  drawer: string;
  queue: string[];
  options: { text: string; answers: string[] }[];
  word: { text: string; answers: string[] } | null;
  strokes: Stroke[];
  pointCount: number;
  solved: Record<string, number>;
  guesses: { by: string; text: string }[];
  startedAt: number;
  members: Record<string, number | null>;
  used: string[];
  gained: Record<string, number>;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pick'), index: z.number().int().min(0).max(2) }),
  z.object({
    type: z.literal('stroke'),
    id: z.string().min(1).max(24),
    color: z.number().int().min(0).max(11),
    size: z.number().int().min(1).max(60),
    points: z
      .array(z.number().int().min(0).max(1000))
      .min(2)
      .max(CANVAS_LIMITS.chunk)
      .refine((p) => p.length % 2 === 0),
  }),
  z.object({ type: z.literal('undo') }),
  z.object({ type: z.literal('clear') }),
  z.object({ type: z.literal('guess'), text: text(60) }),
  z.object({ type: z.literal('next') }),
]);
const usesTeams = (s: State) => s.teamScores !== null;

export const sketchGuess = defineGame({
  id: 'sketch-guess',
  version: 1,
  categoryId: 'drawing-visual',
  tags: ['drawing', 'creative', 'family', 'real-time'],
  minPlayers: 2,
  maxPlayers: 12,
  teams: 'optional',
  competition: 'individual',
  // A shared screen shows the drawing to everyone, so guesses are called out loud and typed by seat.
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 2,
  fields,
  action,
  roundEndPhases: ['reveal'],
  minutes: (c, n) => Math.ceil((c.turnsPerPlayer * n * (c.seconds * 0.8 + 20)) / 60),
  fit: (m, n) => ({ turnsPerPlayer: Math.min(4, Math.max(1, Math.floor((m * 60) / (n * 84)))) }),

  init(c, ctx): State {
    const byTeam = new Set(ctx.players.map((p) => p.team));
    const teams = c.teamPlay && byTeam.size >= 2 && !byTeam.has(null);
    const base = baseState(ctx, ctx.players.length * c.turnsPerPlayer, { teams });
    const s: State = {
      ...base,
      drawer: '',
      queue: [],
      options: [],
      word: null,
      strokes: [],
      pointCount: 0,
      solved: {},
      guesses: [],
      startedAt: 0,
      members: Object.fromEntries(ctx.players.map((p) => [p.id, p.team])),
      used: [],
      gained: {},
    };
    s.queue = Array.from({ length: c.turnsPerPlayer }, () => s.order).flat();
    setup(s, c, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    if (a.type === 'next') {
      inPhase(s, 'reveal');
      need(ctx.isHost, 'HOST_ONLY');
      return advance(s, c, ctx);
    }
    if (a.type === 'guess') {
      inPhase(s, 'drawing');
      need(guessers(s).includes(me), 'NOT_YOUR_TURN');
      need(!(me in s.solved), 'ALREADY_SUBMITTED');
      if (!answersMatch(a.text, [s.word!.text, ...s.word!.answers])) {
        s.guesses = [...s.guesses, { by: me, text: a.text }].slice(-60);
        ctx.emit({ kind: 'guess', playerId: me, text: a.text });
        return;
      }
      s.solved[me] = ctx.now;
      // A team needs one correct guess; individually, play continues for the rest.
      if (usesTeams(s) || guessers(s).every((id) => id in s.solved)) reveal(s, c, ctx);
      return;
    }
    need(me === s.drawer, 'NOT_YOUR_TURN');
    if (a.type === 'pick') {
      inPhase(s, 'picking');
      need(s.options[a.index], 'INVALID_TARGET');
      return begin(s, a.index, c, ctx);
    }
    inPhase(s, 'drawing');
    if (a.type === 'undo') {
      const dropped = s.strokes.pop();
      if (dropped) s.pointCount -= dropped.points.length;
      ctx.emit({ kind: 'undo' });
    } else if (a.type === 'clear') {
      s.strokes = [];
      s.pointCount = 0;
      ctx.emit({ kind: 'clear' });
    } else {
      need(s.pointCount + a.points.length <= CANVAS_LIMITS.points, 'LIMIT_REACHED');
      const stroke: Stroke = { id: a.id, color: a.color, size: a.size, points: a.points };
      const last = s.strokes.at(-1);
      if (last?.id === a.id) last.points.push(...a.points);
      else {
        need(s.strokes.length < CANVAS_LIMITS.strokes, 'LIMIT_REACHED');
        s.strokes.push(structuredClone(stroke));
      }
      s.pointCount += a.points.length;
      ctx.emit({ kind: 'stroke', stroke });
    }
  },

  timeout(s, c, ctx) {
    if (s.phase === 'picking') begin(s, 0, c, ctx);
    else if (s.phase === 'drawing') reveal(s, c, ctx);
    else advance(s, c, ctx);
  },
  leave(s, id, c, ctx) {
    const upcoming = s.queue.slice(s.round);
    s.queue = [...s.queue.slice(0, s.round), ...upcoming.filter((x) => x !== id)];
    s.totalRounds = s.queue.length;
    if (id === s.drawer && s.phase === 'picking') advance(s, c, ctx);
    else if (id === s.drawer && s.phase === 'drawing') reveal(s, c, ctx);
    else if (s.phase === 'drawing' && guessers(s).every((x) => x in s.solved)) reveal(s, c, ctx);
  },
  pending(s) {
    if (s.phase === 'picking') return [s.drawer];
    return s.phase === 'drawing' ? guessers(s).filter((id) => !(id in s.solved)) : [];
  },

  view(s, me) {
    const open = s.phase === 'reveal' || s.phase === 'final';
    const isDrawer = me === s.drawer;
    return {
      drawer: s.drawer,
      isDrawer,
      canGuess: guessers(s).includes(me) && !(me in s.solved),
      options: isDrawer && s.phase === 'picking' ? s.options.map((o) => o.text) : [],
      word: s.word && (isDrawer || open || me in s.solved) ? s.word.text : null,
      pattern: s.word
        ? foldText(s.word.text)
            .split(/\s+/)
            .map((w) => [...w.replace(/\u200c/g, '')].length)
        : [],
      strokes: s.strokes,
      solved: Object.keys(s.solved),
      guesses: s.guesses,
      gained: open ? s.gained : {},
    };
  },
});
type Config = ConfigOf<typeof fields>;

const guessers = (s: State) =>
  s.order.filter((id) => id !== s.drawer && (!usesTeams(s) || s.members[id] === s.members[s.drawer]));
function setup(s: State, c: Config, ctx: GameContext) {
  s.drawer = s.queue[s.round - 1]!;
  const q = { kind: 'draw' as const, difficulty: difficultyLevel(c.difficulty), count: 3 };
  let items = ctx.content.pick({ ...q, exclude: s.used }, ctx.locale, ctx.rng);
  if (items.length < 3) {
    s.used = [];
    items = draw(ctx, q);
  }
  s.used.push(...items.map((i) => i.id));
  s.options = items.map(({ text, answers }) => ({ text, answers }));
  Object.assign(s, { word: null, strokes: [], pointCount: 0, solved: {}, guesses: [], gained: {} });
  enter(s, 'picking', 15, ctx);
}
function begin(s: State, index: number, c: Config, ctx: GameContext) {
  s.word = s.options[index]!;
  s.startedAt = ctx.now;
  enter(s, 'drawing', c.seconds, ctx);
}
function reveal(s: State, c: Config, ctx: GameContext) {
  const quick = (at: number) => 50 + Math.round(50 * Math.max(0, 1 - (at - s.startedAt) / (c.seconds * 1000)));
  s.gained = Object.fromEntries(Object.entries(s.solved).map(([id, at]) => [id, quick(at)]));
  const hits = Object.values(s.gained);
  const ratio = hits.length / Math.max(1, guessers(s).length);
  if (hits.length) s.gained[s.drawer] = Math.round(40 + 60 * ratio);
  for (const [id, p] of Object.entries(s.gained)) addScore(s, id, p);
  if (usesTeams(s) && hits.length) addTeamScore(s, s.members[s.drawer]!, hits[0]!);
  record(s, { word: s.word!.text, drawer: s.drawer, solved: Object.keys(s.solved) });
  enter(s, 'reveal', 10, ctx);
}
function advance(s: State, c: Config, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  setup(s, c, ctx);
}
