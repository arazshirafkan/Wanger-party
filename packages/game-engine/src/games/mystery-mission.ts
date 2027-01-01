import { z } from 'zod';
import { choice, int, type ConfigOf } from '../core/config.ts';
import { baseState, enter, finish, inPhase, need, record, tally } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';
import { buildMission, THEMES, type Puzzle } from './mission-data.ts';

const fields = {
  mission: choice(['random', 'lantern', 'recipe', 'lighthouse', 'carpet', 'comet', 'caravan', 'theatre'], 'random'),
  minutes: int(5, 30, 12),
  penaltySeconds: int(0, 90, 30, 10),
  hints: int(0, 5, 2),
};
interface Clue {
  id: number;
  text: string;
  owner: string;
  shared: boolean;
}
interface State extends BaseState {
  theme: string;
  title: string;
  intro: string;
  stages: Puzzle[];
  clues: Clue[];
  votes: Record<string, string>;
  ruledOut: string[];
  digits: (string | null)[];
  mistakes: number;
  hintsUsed: number;
  sharedAll: boolean;
  lastAttempt: { answer: string; ok: boolean } | null;
  teamPoints: number;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('begin') }),
  z.object({ type: z.literal('share'), clue: z.number().int().min(0).max(100) }),
  z.object({ type: z.literal('vote'), answer: z.string().regex(/^[a-z0-9]{1,12}$/) }),
  z.object({ type: z.literal('hint') }),
]);

export const mysteryMission = defineGame({
  id: 'mystery-mission',
  version: 1,
  categoryId: 'cooperative-missions',
  tags: ['cooperative', 'puzzle', 'story', 'logic', 'family'],
  minPlayers: 2,
  maxPlayers: 10,
  teams: 'none',
  competition: 'cooperative',
  modes: ['online', 'shared-device'],
  minAge: 8,
  energy: 1,
  fields,
  action,
  roundEndPhases: [],
  minutes: (c) => c.minutes,
  fit: (m) => ({ minutes: Math.min(30, Math.max(5, m)) }),

  init(c, ctx): State {
    const theme =
      c.mission === 'random'
        ? ctx.content.choose(
            'mission',
            THEMES.map((x) => x.id),
            1,
            ctx.rng,
          )[0]!
        : c.mission;
    const mission = buildMission(theme, Math.min(8, Math.max(4, ctx.players.length)), ctx.locale, ctx.rng);
    const s: State = {
      ...baseState(ctx, mission.stages.length),
      theme,
      ...mission,
      clues: [],
      votes: {},
      ruledOut: [],
      digits: [null, null, null, null],
      mistakes: 0,
      hintsUsed: 0,
      sharedAll: true,
      lastAttempt: null,
      teamPoints: 0,
    };
    enter(s, 'briefing', 60, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    if (a.type === 'begin') {
      inPhase(s, 'briefing');
      need(ctx.isHost, 'HOST_ONLY');
      return openStage(s, c.minutes * 60, ctx);
    }
    inPhase(s, 'stage');
    const stage = s.stages[s.round - 1]!;
    if (a.type === 'share') {
      const clue = s.clues.find((x) => x.id === a.clue);
      need(clue && clue.owner === me, 'INVALID_TARGET');
      clue!.shared = true;
      return;
    }
    if (a.type === 'hint') {
      need(s.hintsUsed < c.hints && stage.kind !== 'choice', 'LIMIT_REACHED');
      s.hintsUsed++;
      giveHint(s, stage, ctx);
      return;
    }
    if (stage.kind === 'code') need(/^[1-9]{4}$/.test(a.answer), 'INVALID_ACTION');
    else need(stage.options.some((o) => o.id === a.answer) && !s.ruledOut.includes(a.answer), 'INVALID_TARGET');
    // Votes can change until a majority agrees.
    s.votes[me] = a.answer;
    settleVotes(s, c, ctx);
  },

  timeout(s, c, ctx) {
    if (s.phase === 'briefing') return openStage(s, c.minutes * 60, ctx);
    conclude(s, 'failed', ctx);
  },
  leave(s, id, c, ctx) {
    delete s.votes[id];
    // Nobody can solve the stage without these clues, so they go on the board.
    for (const clue of s.clues) if (clue.owner === id) clue.shared = true;
    if (s.phase === 'stage') settleVotes(s, c, ctx);
  },
  pending: (s) => (s.phase === 'stage' ? s.order.filter((id) => !(id in s.votes)) : []),

  view(s, me, c) {
    const stage = s.stages[s.round - 1]!;
    const playing = s.phase === 'stage';
    return {
      title: s.title,
      intro: s.intro,
      stage: playing
        ? {
            kind: stage.kind,
            title: stage.title,
            intro: stage.intro,
            options: stage.options,
            clueCount: s.clues.length,
          }
        : null,
      myClues: s.clues.filter((x) => x.owner === me).map(({ id, text, shared }) => ({ id, text, shared })),
      board: s.clues.filter((x) => x.shared).map(({ id, text, owner }) => ({ id, text, owner })),
      votes: s.votes,
      ruledOut: s.ruledOut,
      digits: s.digits,
      mistakes: s.mistakes,
      hintsLeft: c.hints - s.hintsUsed,
      lastAttempt: s.lastAttempt,
      ending: s.outcome,
      points: s.teamPoints,
      history: s.history,
    };
  },
});
type Config = ConfigOf<typeof fields>;

const secondsLeft = (s: State, ctx: GameContext) => Math.max(0, ((s.deadline ?? ctx.now) - ctx.now) / 1000);
function openStage(s: State, seconds: number, ctx: GameContext) {
  const stage = s.stages[s.round - 1]!;
  const seats = ctx.rng.shuffle(s.order);
  s.clues = stage.clues.map((text, id) => ({ id, text, owner: seats[id % seats.length]!, shared: false }));
  Object.assign(s, { votes: {}, ruledOut: [], digits: [null, null, null, null] });
  enter(s, 'stage', seconds, ctx);
}
function settleVotes(s: State, c: Config, ctx: GameContext) {
  const entry = Object.entries(tally(s.votes)).find(([, count]) => count * 2 > s.order.length);
  if (!entry) return;
  const stage = s.stages[s.round - 1]!;
  const answer = entry[0];
  if (stage.kind === 'choice') return conclude(s, ending(s, answer, ctx), ctx, answer);
  const ok = answer === stage.answer;
  s.lastAttempt = { answer, ok };
  if (ok) {
    s.sharedAll &&= s.clues.every((x) => x.shared);
    s.teamPoints += 100;
    record(s, { stage: stage.title, answer: stage.options.find((o) => o.id === answer)?.label ?? answer });
    const left = secondsLeft(s, ctx);
    s.round++;
    return openStage(s, left, ctx);
  }
  s.mistakes++;
  s.votes = {};
  if (stage.kind !== 'code') s.ruledOut.push(answer);
  const left = secondsLeft(s, ctx) - c.penaltySeconds;
  if (left <= 0) conclude(s, 'failed', ctx);
  else enter(s, 'stage', left, ctx);
}
function giveHint(s: State, stage: Puzzle, ctx: GameContext) {
  if (stage.kind === 'code') {
    const open = s.digits.flatMap((d, i) => (d === null ? [i] : []));
    if (open.length) {
      const i = ctx.rng.pick(open);
      s.digits[i] = stage.answer[i]!;
    }
    return;
  }
  const wrong = stage.options.map((o) => o.id).filter((id) => id !== stage.answer && !s.ruledOut.includes(id));
  s.ruledOut.push(...ctx.rng.sample(wrong, 2));
  for (const [id, v] of Object.entries(s.votes)) if (s.ruledOut.includes(v)) delete s.votes[id];
}
/** The last decision is judged on how the team played up to that point. */
function ending(s: State, decision: string, ctx: GameContext): string {
  const left = secondsLeft(s, ctx);
  if (decision === 'bold') return s.mistakes <= 1 ? 'triumph' : 'escaped';
  if (decision === 'careful') return left >= 60 ? 'solved' : 'escaped';
  return s.sharedAll ? 'friendship' : 'solved';
}
const BONUS: Record<string, number> = { triumph: 150, friendship: 150, solved: 100, escaped: 40, failed: 0 };
function conclude(s: State, outcome: string, ctx: GameContext, decision?: string) {
  s.teamPoints = Math.max(
    0,
    s.teamPoints + BONUS[outcome]! + (outcome === 'failed' ? 0 : Math.round(secondsLeft(s, ctx) / 5)) - s.mistakes * 10,
  );
  for (const id of s.order) s.scores[id] = s.teamPoints;
  record(s, { ending: outcome, ...(decision && { decision }) });
  finish(s, outcome, outcome === 'failed' ? [] : [...s.order]);
}
