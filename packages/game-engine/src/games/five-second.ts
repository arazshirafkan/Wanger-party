import { z } from 'zod';
import { text } from '@wanger/shared';
import { choice, int, type ConfigOf } from '../core/config.ts';
import { addScore, baseState, draw, enter, everyone, finish, inPhase, need, record } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

const fields = {
  turnsPerPlayer: int(1, 8, 3),
  seconds: int(3, 30, 5),
  answerMode: choice(['spoken', 'typed'], 'spoken'),
  judging: choice(['vote', 'host'], 'vote'),
};
interface State extends BaseState {
  queue: string[];
  player: string;
  prompt: { id: string; text: string };
  used: string[];
  answers: string[];
  votes: Record<string, boolean>;
  success: boolean | null;
}
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('begin') }),
  z.object({ type: z.literal('answer'), answers: z.array(text(40, 0)).length(3) }),
  z.object({ type: z.literal('done') }),
  z.object({ type: z.literal('judge'), ok: z.boolean() }),
  z.object({ type: z.literal('next') }),
]);

export const fiveSecond = defineGame({
  id: 'five-second-challenge',
  version: 1,
  categoryId: 'reaction-skill',
  tags: ['quick-thinking', 'loud', 'family', 'party'],
  minPlayers: 2,
  maxPlayers: 12,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 6,
  energy: 3,
  fields,
  action,
  roundEndPhases: ['result'],
  minutes: (c, n) => Math.ceil((c.turnsPerPlayer * n * (c.seconds + 20)) / 60),
  fit: (m, n) => ({ turnsPerPlayer: Math.min(8, Math.max(1, Math.floor((m * 60) / (n * 25)))) }),

  init(c, ctx): State {
    const base = baseState(ctx, ctx.players.length * c.turnsPerPlayer);
    const s: State = {
      ...base,
      queue: Array.from({ length: c.turnsPerPlayer }, () => base.order).flat(),
      player: '',
      prompt: { id: '', text: '' },
      used: [],
      answers: [],
      votes: {},
      success: null,
    };
    setup(s, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    switch (a.type) {
      case 'begin':
        inPhase(s, 'ready');
        need(me === s.player, 'NOT_YOUR_TURN');
        return enter(s, 'answering', c.seconds, ctx);
      case 'answer':
        inPhase(s, 'answering');
        need(me === s.player, 'NOT_YOUR_TURN');
        need(c.answerMode === 'typed', 'INVALID_ACTION');
        // Saved as they type, so a buzzer-beater still counts.
        s.answers = a.answers;
        return;
      case 'done':
        inPhase(s, 'answering');
        need(me === s.player, 'NOT_YOUR_TURN');
        return judge(s, c, ctx);
      case 'judge':
        inPhase(s, 'judging');
        if (c.judging === 'host') {
          need(ctx.isHost, 'HOST_ONLY');
          return settle(s, a.ok, ctx);
        }
        need(me !== s.player, 'NOT_YOUR_TURN');
        need(!(me in s.votes), 'ALREADY_SUBMITTED');
        s.votes[me] = a.ok;
        if (everyone(s, s.votes, jury(s))) settle(s, approved(s), ctx);
        return;
      case 'next':
        inPhase(s, 'result');
        need(ctx.isHost || me === s.player, 'HOST_ONLY');
        return advance(s, ctx);
    }
  },

  timeout(s, c, ctx) {
    if (s.phase === 'ready') enter(s, 'answering', c.seconds, ctx);
    else if (s.phase === 'answering') judge(s, c, ctx);
    else if (s.phase === 'judging') settle(s, approved(s), ctx);
    else advance(s, ctx);
  },
  leave(s, id, _c, ctx) {
    s.queue = [...s.queue.slice(0, s.round), ...s.queue.slice(s.round).filter((x) => x !== id)];
    s.totalRounds = s.queue.length;
    if (id === s.player && s.phase !== 'result') advance(s, ctx);
    else if (s.phase === 'judging' && everyone(s, s.votes, jury(s))) settle(s, approved(s), ctx);
  },
  pending(s, c) {
    if (s.phase === 'ready' || s.phase === 'answering') return [s.player];
    return s.phase === 'judging' && c.judging === 'vote' ? jury(s).filter((id) => !(id in s.votes)) : [];
  },

  view: (s, me, c) => ({
    player: s.player,
    // Kept back until the clock starts, including from the player.
    prompt: s.phase === 'ready' ? null : s.prompt.text,
    answerMode: c.answerMode,
    judging: c.judging,
    answers: s.phase === 'answering' && me !== s.player ? [] : s.answers,
    voted: Object.keys(s.votes),
    myVote: s.votes[me] ?? null,
    success: s.success,
  }),
});
type Config = ConfigOf<typeof fields>;

const jury = (s: State) => s.order.filter((id) => id !== s.player);
const approved = (s: State) => {
  const v = Object.values(s.votes);
  return v.length > 0 && v.filter(Boolean).length * 2 >= v.length;
};
function setup(s: State, ctx: GameContext) {
  s.player = s.queue[s.round - 1]!;
  let [item] = ctx.content.pick({ kind: 'five', count: 1, exclude: s.used }, ctx.locale, ctx.rng);
  if (!item) {
    s.used = [];
    [item] = draw(ctx, { kind: 'five', count: 1 });
  }
  s.prompt = { id: item!.id, text: item!.text };
  s.used.push(item!.id);
  Object.assign(s, { answers: [], votes: {}, success: null });
  enter(s, 'ready', 45, ctx);
}
function judge(s: State, c: Config, ctx: GameContext) {
  // Fewer than three typed answers can never pass.
  if (c.answerMode === 'typed' && s.answers.filter(Boolean).length < 3) return settle(s, false, ctx);
  enter(s, 'judging', 30, ctx);
}
function settle(s: State, ok: boolean, ctx: GameContext) {
  s.success = ok;
  if (ok) addScore(s, s.player, 10);
  record(s, { player: s.player, prompt: s.prompt.text, success: ok });
  enter(s, 'result', 8, ctx);
}
function advance(s: State, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  setup(s, ctx);
}
