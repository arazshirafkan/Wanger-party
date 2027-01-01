import { z } from 'zod';
import { choice, int } from '../core/config.ts';
import { addScore, baseState, enter, everyone, finish, inPhase, need, record } from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

const HANDS = ['rock', 'paper', 'scissors'] as const;
type Hand = (typeof HANDS)[number];
const BEATS: Record<Hand, Hand> = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
const fields = { bestOf: choice(['1', '3', '5', '7', '9'], '5'), seconds: int(5, 30, 10) };
interface State extends BaseState {
  hands: Record<string, Hand>;
  gained: Record<string, number>;
}
const action = z.discriminatedUnion('type', [z.object({ type: z.literal('throw'), hand: z.enum(HANDS) })]);

/** Points per player: one for every opponent beaten. Not choosing loses to any choice. */
export function resolveHands(ids: readonly string[], hands: Record<string, Hand>): Record<string, number> {
  const beats = (a?: Hand, b?: Hand) => a !== undefined && (b === undefined || BEATS[a] === b);
  return Object.fromEntries(ids.map((id) => [id, ids.filter((o) => o !== id && beats(hands[id], hands[o])).length]));
}

export const rockPaperScissors = defineGame({
  id: 'rock-paper-scissors',
  version: 1,
  categoryId: 'reaction-skill',
  tags: ['quick', 'simultaneous', 'family', 'duel'],
  minPlayers: 2,
  maxPlayers: 10,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 4,
  energy: 3,
  fields,
  action,
  roundEndPhases: ['reveal'],
  minutes: (c) => Math.max(1, Math.ceil((Number(c.bestOf) * 12) / 60)),
  fit: (m) => ({ bestOf: m >= 2 ? ('9' as const) : ('5' as const) }),

  init(c, ctx): State {
    const s: State = { ...baseState(ctx, Number(c.bestOf), { shuffle: false }), hands: {}, gained: {} };
    enter(s, 'choosing', c.seconds, ctx);
    return s;
  },
  act(s, a, _c, ctx) {
    inPhase(s, 'choosing');
    need(!(ctx.playerId in s.hands), 'ALREADY_SUBMITTED');
    s.hands[ctx.playerId] = a.hand;
    if (everyone(s, s.hands)) resolve(s, ctx);
  },
  timeout(s, c, ctx) {
    if (s.phase === 'choosing') return resolve(s, ctx);
    const scores = s.order.map((id) => s.scores[id]!).sort((a, b) => b - a);
    const wins = Math.ceil(Number(c.bestOf) / 2);
    const duelOver = s.order.length === 2 && scores[0]! >= wins;
    const drawn = scores[0] === scores[1];
    // Tied after the last round: sudden death, capped so idle players cannot stall a room.
    const overtime = s.round >= s.totalRounds && drawn && s.round < Number(c.bestOf) + 5;
    if (duelOver || (s.round >= s.totalRounds && !overtime)) return finish(s);
    s.round++;
    if (overtime) s.totalRounds++;
    s.hands = {};
    enter(s, 'choosing', c.seconds, ctx);
  },
  leave(s, _id, _c, ctx) {
    if (s.order.length < 2) finish(s);
    else if (s.phase === 'choosing' && everyone(s, s.hands)) resolve(s, ctx);
  },
  pending: (s) => (s.phase === 'choosing' ? s.order.filter((id) => !(id in s.hands)) : []),
  view: (s, me) => ({
    mine: s.hands[me] ?? null,
    chosen: Object.keys(s.hands),
    hands: s.phase === 'choosing' ? null : s.hands,
    gained: s.phase === 'choosing' ? {} : s.gained,
    history: s.history,
  }),
});

function resolve(s: State, ctx: GameContext) {
  s.gained = resolveHands(s.order, s.hands);
  for (const [id, p] of Object.entries(s.gained)) addScore(s, id, p);
  record(s, { hands: s.hands, gained: s.gained });
  enter(s, 'reveal', 4, ctx);
}
