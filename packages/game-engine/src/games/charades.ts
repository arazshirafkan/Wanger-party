import { z } from 'zod';
import { bool, choice, int, multi, type ConfigOf } from '../core/config.ts';
import {
  addTeamScore,
  baseState,
  DIFFICULTIES,
  difficultyLevel,
  draw,
  enter,
  finish,
  inPhase,
  need,
  nextPlayer,
  record,
} from '../core/helpers.ts';
import { defineGame, SCREEN, type BaseState, type ContentItem, type GameContext } from '../core/types.ts';

const TOPICS = ['actions', 'animals', 'jobs', 'objects', 'emotions', 'stories'] as const;
const fields = {
  turnsPerTeam: int(1, 10, 3),
  seconds: int(30, 180, 60, 10),
  difficulty: choice(DIFFICULTIES, 'any'),
  topics: multi(TOPICS, TOPICS),
  passLimit: int(0, 10, 3),
  passPenalty: bool(false),
  rivalsSeePrompt: bool(true),
};
interface State extends BaseState {
  team: number;
  actor: string;
  lastActor: Record<string, string>;
  prompt: ContentItem | null;
  used: string[];
  turn: { text: string; result: 'correct' | 'passed' | 'missed' }[];
  passes: number;
  /** Seat → team, so a view can tell rivals from teammates. */
  members: Record<string, number>;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('begin') }),
  z.object({ type: z.literal('correct') }),
  z.object({ type: z.literal('pass') }),
  z.object({ type: z.literal('toggle'), index: z.number().int().min(0).max(200) }),
  z.object({ type: z.literal('next') }),
]);
const teamOf = (ctx: GameContext, id: string) => ctx.players.find((p) => p.id === id)?.team ?? null;
const teams = (s: State) => Object.keys(s.teamScores!).map(Number);

export const charades = defineGame({
  id: 'charades',
  version: 1,
  categoryId: 'acting-performance',
  tags: ['acting', 'teams', 'active', 'family', 'classic'],
  minPlayers: 4,
  maxPlayers: 20,
  teams: 'required',
  competition: 'team',
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 3,
  fields,
  action,
  roundEndPhases: ['turn-end'],
  minutes: (c) => Math.ceil((c.turnsPerTeam * 2 * (c.seconds + 30)) / 60),
  fit: (m) => ({ turnsPerTeam: Math.min(10, Math.max(1, Math.floor((m * 60) / 180))) }),

  init(c, ctx): State {
    const base = baseState(ctx, 0, { teams: true });
    const s: State = {
      ...base,
      team: 0,
      actor: '',
      lastActor: {},
      prompt: null,
      used: [],
      turn: [],
      passes: 0,
      members: {},
    };
    s.totalRounds = c.turnsPerTeam * teams(s).length;
    s.team = teams(s)[0]!;
    setup(s, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    if (a.type === 'toggle') {
      inPhase(s, 'turn-end');
      need(ctx.isHost, 'HOST_ONLY');
      const item = s.turn[a.index];
      need(item && item.result !== 'passed', 'INVALID_TARGET');
      item!.result = item!.result === 'correct' ? 'missed' : 'correct';
      addTeamScore(s, s.team, item!.result === 'correct' ? 1 : -1);
      const last = s.history.at(-1)!;
      last.summary.items = s.turn;
      last.scores = { ...s.teamScores! };
      return;
    }
    if (a.type === 'next') {
      inPhase(s, 'turn-end');
      need(ctx.isHost, 'HOST_ONLY');
      return advance(s, ctx);
    }
    need(ctx.playerId === s.actor, 'NOT_YOUR_TURN');
    if (a.type === 'begin') {
      inPhase(s, 'ready');
      deal(s, c, ctx);
      return enter(s, 'acting', c.seconds, ctx);
    }
    inPhase(s, 'acting');
    if (a.type === 'correct') {
      s.turn.push({ text: s.prompt!.text, result: 'correct' });
      addTeamScore(s, s.team, 1);
    } else {
      need(s.passes < c.passLimit, 'LIMIT_REACHED');
      s.passes++;
      s.turn.push({ text: s.prompt!.text, result: 'passed' });
      if (c.passPenalty) addTeamScore(s, s.team, -1);
    }
    deal(s, c, ctx);
  },

  timeout(s, c, ctx) {
    if (s.phase === 'ready') {
      deal(s, c, ctx);
      enter(s, 'acting', c.seconds, ctx);
    } else if (s.phase === 'acting') {
      if (s.prompt) s.turn.push({ text: s.prompt.text, result: 'missed' });
      s.prompt = null;
      record(s, { team: s.team, actor: s.actor, items: s.turn });
      enter(s, 'turn-end', 20, ctx);
    } else advance(s, ctx);
  },

  leave(s, id, _c, ctx) {
    const alive = teams(s).filter((t) => s.order.some((p) => teamOf(ctx, p) === t));
    if (alive.length < 2) return finish(s);
    if (id === s.actor && s.phase !== 'turn-end') {
      if (!alive.includes(s.team)) s.team = nextTeam(s, ctx);
      setup(s, ctx);
    }
  },

  pending: (s) => (s.phase === 'ready' || s.phase === 'acting' ? [s.actor] : []),

  view(s, me, c) {
    const iAmActor = me === s.actor;
    return {
      actor: s.actor,
      team: s.team,
      prompt: s.phase === 'acting' && iAmActor ? { text: s.prompt!.text, category: s.prompt!.category } : null,
      // Rivals act as referees; teammates must never receive the prompt.
      refereePrompt:
        s.phase === 'acting' && c.rivalsSeePrompt && me !== SCREEN && s.members[me] !== s.team ? s.prompt!.text : null,
      turn: s.turn,
      passesLeft: c.passLimit - s.passes,
      history: s.history,
    };
  },
});
type Config = ConfigOf<typeof fields>;

function setup(s: State, ctx: GameContext) {
  s.members = Object.fromEntries(ctx.players.map((p) => [p.id, p.team ?? -1]));
  const mates = s.order.filter((id) => teamOf(ctx, id) === s.team);
  s.actor = nextPlayer(mates, s.lastActor[s.team] ?? null)!;
  s.lastActor[s.team] = s.actor;
  Object.assign(s, { prompt: null, turn: [], passes: 0 });
  enter(s, 'ready', 60, ctx);
}
function deal(s: State, c: Config, ctx: GameContext) {
  const q = { kind: 'act' as const, categories: c.topics, difficulty: difficultyLevel(c.difficulty), count: 1 };
  let [item] = ctx.content.pick({ ...q, exclude: s.used }, ctx.locale, ctx.rng);
  // Deck exhausted: start it over rather than stopping the game.
  if (!item) {
    s.used = [];
    [item] = draw(ctx, q);
  }
  s.prompt = item!;
  s.used.push(item!.id);
}
function nextTeam(s: State, ctx: GameContext) {
  const all = teams(s);
  for (let i = 1; i <= all.length; i++) {
    const t = all[(all.indexOf(s.team) + i) % all.length]!;
    if (s.order.some((id) => teamOf(ctx, id) === t)) return t;
  }
  return s.team;
}
function advance(s: State, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  s.team = nextTeam(s, ctx);
  setup(s, ctx);
}
