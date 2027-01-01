import { z } from 'zod';
import { bool, int, type ConfigOf } from '../core/config.ts';
import { addScore, baseState, enter, finish, inPhase, need, record } from '../core/helpers.ts';
import { rankOf, suitOf } from './cards.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

const ACE = 1;
const TWO = 2;
const SEVEN = 7;
const EIGHT = 8;
const TEN = 10;
const JACK = 11;
const SPECIAL = [ACE, TWO, SEVEN, EIGHT, TEN, JACK];
const MAX_TURNS = 500;

const fields = {
  rounds: int(1, 5, 1),
  handSize: int(5, 9, 7),
  turnSeconds: int(10, 90, 30, 5),
  stackSevens: bool(true),
  giftTwos: bool(true),
};
interface Last {
  kind: 'play' | 'draw' | 'penalty' | 'pass';
  player: string;
  card?: number;
  count?: number;
  target?: string;
}
interface State extends BaseState {
  /** Seats in playing order. Keeps its shape when someone leaves. */
  seats: string[];
  hands: Record<string, number[]>;
  deck: number[];
  pile: number[];
  /** The suit to follow; a jack changes it. */
  suit: number;
  direction: 1 | -1;
  current: string;
  /** Cards waiting for whoever does not answer a seven. */
  penalty: number;
  /** The card just drawn, which may still be played this turn. */
  drawn: number | null;
  last: Last | null;
  turns: number;
  /** Turns in a row in which no card moved. */
  stuck: number;
  roundWinner: string | null;
  gained: Record<string, number>;
}
const card = z.number().int().min(0).max(103);
const action = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('play'),
    card,
    suit: z.number().int().min(0).max(3).optional(),
    target: z.string().max(64).optional(),
    gift: card.optional(),
  }),
  z.object({ type: z.literal('draw') }),
  z.object({ type: z.literal('pass') }),
  z.object({ type: z.literal('next') }),
]);

export const haftKhabis = defineGame({
  id: 'haft-khabis',
  version: 1,
  categoryId: 'card-games',
  tags: ['cards', 'turn-based', 'classic', 'family', 'iranian'],
  minPlayers: 2,
  maxPlayers: 8,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 8,
  energy: 2,
  fields,
  action,
  roundEndPhases: ['round-end'],
  minutes: (c, n) => Math.ceil((c.rounds * n * c.handSize * 1.6 * Math.min(10, c.turnSeconds)) / 60),
  fit: (m, n) => ({ rounds: Math.min(5, Math.max(1, Math.floor((m * 60) / (n * 7 * 16)))) }),

  init(c, ctx): State {
    const base = baseState(ctx, c.rounds);
    const s: State = {
      ...base,
      seats: [...base.order],
      hands: {},
      deck: [],
      pile: [],
      suit: 0,
      direction: 1,
      current: base.order[0]!,
      penalty: 0,
      drawn: null,
      last: null,
      turns: 0,
      stuck: 0,
      roundWinner: null,
      gained: {},
    };
    deal(s, c, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    if (a.type === 'next') {
      inPhase(s, 'round-end');
      need(ctx.isHost, 'HOST_ONLY');
      return advance(s, c, ctx);
    }
    inPhase(s, 'turn');
    need(me === s.current, 'NOT_YOUR_TURN');
    if (a.type === 'draw') {
      need(s.drawn === null, 'ALREADY_SUBMITTED');
      return drawTurn(s, c, ctx, true);
    }
    if (a.type === 'pass') {
      need(s.drawn !== null, 'INVALID_ACTION');
      return pass(s, c, ctx);
    }
    const hand = s.hands[me]!;
    need(hand.includes(a.card), 'INVALID_TARGET');
    need(playable(s, me, c).includes(a.card), 'CARD_DOES_NOT_FIT');
    const rank = rankOf(a.card);
    const rest = hand.filter((x) => x !== a.card);
    const gives = rank === TWO && c.giftTwos && rest.length > 0;
    if (rank === JACK) need(a.suit !== undefined, 'INVALID_ACTION');
    if (gives) {
      need(a.target !== undefined && a.target !== me && s.order.includes(a.target), 'INVALID_TARGET');
      need(a.gift !== undefined && rest.includes(a.gift), 'INVALID_TARGET');
    }
    s.hands[me] = rest;
    s.pile.push(a.card);
    s.suit = rank === JACK ? a.suit! : suitOf(a.card);
    s.last = { kind: 'play', player: me, card: a.card };
    s.stuck = 0;
    if (gives) {
      s.hands[me] = rest.filter((x) => x !== a.gift);
      s.hands[a.target!]!.push(a.gift!);
      s.last.target = a.target!;
    }
    if (!s.hands[me].length) return endRound(s, me, ctx);
    if (rank === SEVEN) s.penalty += 2;
    if (rank === TEN) s.direction = s.direction === 1 ? -1 : 1;
    // With two players, turning round comes back to the same person.
    const again = rank === EIGHT || (rank === TEN && s.order.length === 2);
    if (!again) s.current = after(s, me);
    if (rank === ACE) s.current = after(s, s.current);
    turn(s, c, ctx);
  },

  timeout(s, c, ctx) {
    if (s.phase === 'round-end') return advance(s, c, ctx);
    if (s.drawn !== null) return pass(s, c, ctx);
    drawTurn(s, c, ctx, false);
  },
  leave(s, id, c, ctx) {
    // Their cards go under the deck, so none is lost and nobody sees them.
    s.deck.unshift(...ctx.rng.shuffle(s.hands[id] ?? []));
    delete s.hands[id];
    if (s.order.length < 2) return finish(s);
    if (s.phase === 'turn' && s.current === id) {
      s.current = after(s, id);
      turn(s, c, ctx);
    }
  },
  pending: (s) => (s.phase === 'turn' ? [s.current] : []),

  view(s, me, c) {
    const open = s.phase !== 'turn';
    const myTurn = s.phase === 'turn' && s.current === me;
    return {
      hand: [...(s.hands[me] ?? [])].sort((a, b) => (a % 52) - (b % 52)),
      playable: myTurn ? playable(s, me, c) : [],
      // Whether I hold an undecided drawn card. The others only see that I drew.
      drawn: myTurn ? s.drawn : null,
      counts: Object.fromEntries(s.seats.filter((id) => s.order.includes(id)).map((id) => [id, s.hands[id]!.length])),
      seats: s.seats.filter((id) => s.order.includes(id)),
      current: s.current,
      direction: s.direction,
      top: s.pile.at(-1)!,
      suit: s.suit,
      penalty: s.penalty,
      deck: s.deck.length,
      last: s.last,
      gifts: c.giftTwos,
      roundWinner: s.roundWinner,
      hands: open ? s.hands : null,
      gained: open ? s.gained : {},
    };
  },
});
type Config = ConfigOf<typeof fields>;

/** The next seat in the current direction that is still taken. */
function after(s: State, from: string): string {
  const n = s.seats.length;
  const at = s.seats.indexOf(from);
  for (let i = 1; i <= n; i++) {
    const id = s.seats[(((at + i * s.direction) % n) + n) % n]!;
    if (s.order.includes(id)) return id;
  }
  return from;
}
function playable(s: State, me: string, c: Config): number[] {
  const hand = s.hands[me] ?? [];
  if (s.penalty > 0) return c.stackSevens ? hand.filter((x) => rankOf(x) === SEVEN) : [];
  const fits = (x: number) => rankOf(x) === JACK || suitOf(x) === s.suit || rankOf(x) === rankOf(s.pile.at(-1)!);
  return hand.filter((x) => (s.drawn === null || x === s.drawn) && fits(x));
}
/** Takes cards from the deck, turning the pile over when it runs out. */
function take(s: State, id: string, count: number, ctx: GameContext): number[] {
  const got: number[] = [];
  while (got.length < count) {
    if (!s.deck.length) {
      const top = s.pile.pop()!;
      s.deck = ctx.rng.shuffle(s.pile);
      s.pile = [top];
      if (!s.deck.length) break;
    }
    got.push(s.deck.pop()!);
  }
  s.hands[id]!.push(...got);
  return got;
}
function drawTurn(s: State, c: Config, ctx: GameContext, present: boolean) {
  const me = s.current;
  if (s.penalty > 0) {
    const got = take(s, me, s.penalty, ctx);
    s.penalty = 0;
    s.last = { kind: 'penalty', player: me, count: got.length };
    return pass(s, c, ctx, got.length);
  }
  const [got] = take(s, me, 1, ctx);
  if (got === undefined) return pass(s, c, ctx);
  s.stuck = 0;
  s.last = { kind: 'draw', player: me };
  s.drawn = got;
  if (present && playable(s, me, c).length) return enter(s, 'turn', c.turnSeconds, ctx);
  pass(s, c, ctx, 1);
}
function pass(s: State, c: Config, ctx: GameContext, moved = 0) {
  if (!moved && s.drawn === null) {
    s.stuck++;
    s.last = { kind: 'pass', player: s.current };
  }
  s.current = after(s, s.current);
  turn(s, c, ctx);
}
function turn(s: State, c: Config, ctx: GameContext) {
  s.drawn = null;
  s.turns++;
  // Nobody can move, or the cards go round for ever: the shortest hand wins.
  if (s.stuck >= s.order.length || s.turns > MAX_TURNS) {
    const least = Math.min(...s.order.map((id) => s.hands[id]!.length));
    const best = s.order.filter((id) => s.hands[id]!.length === least);
    return endRound(s, best.length === 1 ? best[0]! : null, ctx);
  }
  enter(s, 'turn', c.turnSeconds, ctx);
}
function deal(s: State, c: Config, ctx: GameContext) {
  const decks = s.order.length * c.handSize > 36 ? 2 : 1;
  s.deck = ctx.rng.shuffle(Array.from({ length: decks * 52 }, (_, i) => i));
  s.hands = Object.fromEntries(s.order.map((id) => [id, s.deck.splice(-c.handSize)]));
  // The first card has no effect on anybody.
  const first = s.deck.findIndex((x) => !SPECIAL.includes(rankOf(x)));
  s.pile = s.deck.splice(first, 1);
  Object.assign(s, { suit: suitOf(s.pile[0]!), direction: 1, penalty: 0, last: null, turns: 0, stuck: 0 });
  Object.assign(s, { roundWinner: null, gained: {} });
  turn(s, c, ctx);
}
function endRound(s: State, winner: string | null, ctx: GameContext) {
  s.roundWinner = winner;
  s.penalty = 0;
  const left = Object.fromEntries(s.order.map((id) => [id, s.hands[id]!.length]));
  if (winner) {
    const points = s.order.reduce((sum, id) => sum + (id === winner ? 0 : left[id]!), 0);
    s.gained = { [winner]: points };
    addScore(s, winner, points);
  }
  record(s, { winner, left });
  enter(s, 'round-end', 20, ctx);
}
function advance(s: State, c: Config, ctx: GameContext) {
  if (s.round >= s.totalRounds) return finish(s);
  s.round++;
  // The winner leads the next round.
  s.current = s.roundWinner && s.order.includes(s.roundWinner) ? s.roundWinner : after(s, s.current);
  deal(s, c, ctx);
}
