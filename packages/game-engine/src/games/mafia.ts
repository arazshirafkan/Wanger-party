import { z } from 'zod';
import { bool, choice, int, type ConfigOf } from '../core/config.ts';
import {
  addScore,
  baseState,
  enter,
  everyone,
  fail,
  finish,
  inPhase,
  need,
  plurality,
  record,
  tally,
} from '../core/helpers.ts';
import { defineGame, type BaseState, type GameContext } from '../core/types.ts';

export type Role = 'mafia' | 'godfather' | 'doctor' | 'detective' | 'sniper' | 'tough' | 'jester' | 'citizen';
const isEvil = (r: Role | undefined) => r === 'mafia' || r === 'godfather';
/** Roles with something to choose at night. */
const ACTS: readonly Role[] = ['mafia', 'godfather', 'doctor', 'detective', 'sniper'];
const fields = {
  mafiaCount: choice(['auto', '1', '2', '3', '4', '5'], 'auto'),
  doctor: bool(true),
  detective: bool(true),
  godfather: bool(false),
  sniper: bool(false),
  tough: bool(false),
  jester: bool(false),
  nightSeconds: int(20, 120, 45, 5),
  daySeconds: int(30, 600, 150, 15),
  voteSeconds: int(15, 120, 45, 5),
  revealRoles: bool(true),
  doctorSelfSave: bool(true),
};
interface State extends BaseState {
  roles: Record<string, Role>;
  acked: string[];
  /** Night choices. Citizens submit "sleep" so that activity reveals nothing. */
  night: Record<string, string>;
  findings: Record<string, { target: string; mafia: boolean }[]>;
  lastSaved: string | null;
  /** Players whose one bullet or one extra life is gone. */
  spent: string[];
  readyToVote: string[];
  votes: Record<string, string>;
  log: {
    day: number;
    kind: 'killed' | 'saved' | 'quiet' | 'voted-out' | 'no-verdict' | 'left';
    player?: string;
    role?: Role;
  }[];
}
const SKIP = 'skip';
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ack') }),
  z.object({ type: z.literal('night'), target: z.string().max(64) }),
  z.object({ type: z.literal('ready-to-vote') }),
  z.object({ type: z.literal('vote'), target: z.string().max(64) }),
  z.object({ type: z.literal('continue') }),
]);
/** Roughly a quarter to a third of the table, never a majority at the start. */
export const mafiaSize = (players: number, wanted: string): number => {
  const max = Math.max(1, Math.ceil(players / 2) - 1);
  return Math.min(max, wanted === 'auto' ? Math.max(1, Math.floor(players / 3.5)) : Number(wanted));
};

export const mafia = defineGame({
  id: 'mafia',
  version: 2,
  categoryId: 'social-deduction',
  tags: ['bluffing', 'hidden-roles', 'voting', 'classic'],
  minPlayers: 4,
  maxPlayers: 20,
  teams: 'none',
  competition: 'individual',
  modes: ['online', 'shared-device'],
  minAge: 10,
  energy: 2,
  fields,
  action,
  roundEndPhases: ['verdict'],
  minutes: (c, n) => Math.ceil((Math.ceil(n / 2) * (c.nightSeconds + c.daySeconds * 0.7 + c.voteSeconds + 15)) / 60),
  fit: (m, n) => ({
    daySeconds: Math.min(600, Math.max(30, Math.round(((m * 60) / Math.ceil(n / 2) - 105) / 0.7 / 15) * 15)),
  }),

  init(c, ctx): State {
    const base = baseState(ctx, Math.ceil(ctx.players.length / 2), { shuffle: false });
    const n = base.order.length;
    const roles: Role[] = Array<Role>(mafiaSize(n, c.mafiaCount)).fill('mafia');
    // Alone, a godfather would leave the detective nothing to find.
    if (c.godfather && roles.length > 1) roles[0] = 'godfather';
    // Keep at least one plain citizen, so a claim of "citizen" stays plausible.
    const specials: Role[] = [];
    if (c.detective) specials.push('detective');
    if (c.doctor) specials.push('doctor');
    if (c.sniper) specials.push('sniper');
    if (c.tough) specials.push('tough');
    if (c.jester) specials.push('jester');
    for (const r of specials) if (roles.length < n - 1) roles.push(r);
    while (roles.length < n) roles.push('citizen');
    const dealt = ctx.rng.shuffle(roles);
    const s: State = {
      ...base,
      roles: Object.fromEntries(base.order.map((id, i) => [id, dealt[i]!])),
      acked: [],
      night: {},
      findings: {},
      lastSaved: null,
      spent: [],
      readyToVote: [],
      votes: {},
      log: [],
    };
    enter(s, 'roles', 60, ctx);
    return s;
  },

  act(s, a, c, ctx) {
    const me = ctx.playerId;
    switch (a.type) {
      case 'ack':
        inPhase(s, 'roles');
        if (!s.acked.includes(me)) s.acked.push(me);
        if (s.order.every((id) => s.acked.includes(id))) startNight(s, c, ctx);
        return;
      case 'night': {
        inPhase(s, 'night');
        need(!(me in s.night), 'ALREADY_SUBMITTED');
        const role = s.roles[me]!;
        if (!ACTS.includes(role) || (role === 'sniper' && s.spent.includes(me)))
          need(a.target === SKIP, 'INVALID_TARGET');
        else if (a.target !== SKIP) {
          need(s.order.includes(a.target), 'INVALID_TARGET');
          if (isEvil(role)) need(!isEvil(s.roles[a.target]), 'INVALID_TARGET');
          if (role === 'detective' || role === 'sniper') need(a.target !== me, 'INVALID_TARGET');
          if (role === 'doctor') {
            need(a.target !== s.lastSaved, 'INVALID_TARGET');
            need(c.doctorSelfSave || a.target !== me, 'INVALID_TARGET');
          }
        }
        s.night[me] = a.target;
        if (role === 'detective' && a.target !== SKIP) {
          // The godfather passes for a townsperson.
          (s.findings[me] ??= []).push({ target: a.target, mafia: s.roles[a.target] === 'mafia' });
        }
        if (everyone(s, s.night)) dawn(s, c, ctx);
        return;
      }
      case 'ready-to-vote':
        inPhase(s, 'day');
        if (!s.readyToVote.includes(me)) s.readyToVote.push(me);
        if (s.readyToVote.length * 2 > s.order.length) startVote(s, c, ctx);
        return;
      case 'vote':
        inPhase(s, 'vote');
        need(!(me in s.votes), 'ALREADY_SUBMITTED');
        need(a.target === SKIP || (a.target !== me && s.order.includes(a.target)), 'INVALID_TARGET');
        s.votes[me] = a.target;
        if (everyone(s, s.votes)) verdict(s, c, ctx);
        return;
      case 'continue':
        inPhase(s, 'verdict');
        if (!ctx.isHost) fail('HOST_ONLY');
        startNight(s, c, ctx, true);
    }
  },

  timeout(s, c, ctx) {
    if (s.phase === 'roles') startNight(s, c, ctx);
    else if (s.phase === 'night') dawn(s, c, ctx);
    else if (s.phase === 'day') startVote(s, c, ctx);
    else if (s.phase === 'vote') verdict(s, c, ctx);
    else startNight(s, c, ctx, true);
  },

  leave(s, id, c, ctx) {
    s.log.push({ day: s.round, kind: 'left', player: id, ...(c.revealRoles && { role: s.roles[id] }) });
    delete s.night[id];
    delete s.votes[id];
    for (const [voter, t] of Object.entries(s.votes)) if (t === id) delete s.votes[voter];
    // A night action aimed at someone who left simply has no effect.
    for (const [actor, t] of Object.entries(s.night)) if (t === id) s.night[actor] = SKIP;
    if (concluded(s)) return;
    if (s.phase === 'night' && everyone(s, s.night)) dawn(s, c, ctx);
    else if (s.phase === 'vote' && everyone(s, s.votes)) verdict(s, c, ctx);
    else if (s.phase === 'roles' && s.order.every((x) => s.acked.includes(x))) startNight(s, c, ctx);
    else if (s.phase === 'day' && s.readyToVote.filter((x) => s.order.includes(x)).length * 2 > s.order.length)
      startVote(s, c, ctx);
  },

  pending(s) {
    if (s.phase === 'roles') return s.order.filter((id) => !s.acked.includes(id));
    if (s.phase === 'night') return s.order.filter((id) => !(id in s.night));
    if (s.phase === 'day') return s.order.filter((id) => !s.readyToVote.includes(id));
    if (s.phase === 'vote') return s.order.filter((id) => !(id in s.votes));
    return [];
  },

  hideScores: () => true,

  view(s, me, c) {
    const role = s.roles[me]!;
    const final = s.phase === 'final';
    const showVotes = s.phase === 'verdict' || final;
    const isMafia = isEvil(role);
    return {
      role,
      alive: s.order,
      dead: s.order.includes(me) ? false : true,
      // Partners are known to mafia only; everyone sees all roles once it is over.
      partners: isMafia ? Object.keys(s.roles).filter((id) => id !== me && isEvil(s.roles[id])) : [],
      partnerChoices:
        isMafia && s.phase === 'night'
          ? Object.fromEntries(Object.entries(s.night).filter(([id]) => isEvil(s.roles[id])))
          : {},
      spent: s.spent.includes(me),
      findings: s.findings[me] ?? [],
      myNight: s.night[me] ?? null,
      myVote: s.votes[me] ?? null,
      blocked:
        role === 'doctor' && s.lastSaved
          ? [s.lastSaved, ...(c.doctorSelfSave ? [] : [me])]
          : role === 'doctor' && !c.doctorSelfSave
            ? [me]
            : [],
      readyToVote: s.readyToVote.length,
      iAmReady: s.readyToVote.includes(me),
      votes: showVotes ? s.votes : null,
      log: s.log,
      mafiaCount: Object.values(s.roles).filter(isEvil).length,
      roles: final ? s.roles : null,
    };
  },
});
type Config = ConfigOf<typeof fields>;

function startNight(s: State, c: Config, ctx: GameContext, advance = false) {
  if (advance) s.round++;
  s.totalRounds = Math.max(s.totalRounds, s.round);
  s.night = {};
  enter(s, 'night', c.nightSeconds, ctx);
}
function dawn(s: State, c: Config, ctx: GameContext) {
  const choices = (ok: (r: Role) => boolean) =>
    Object.fromEntries(Object.entries(s.night).filter(([id, t]) => ok(s.roles[id]!) && t !== SKIP));
  const attacks = choices(isEvil);
  // A split mafia still strikes: pick among the most-voted targets.
  const counts = tally(attacks);
  const top = Math.max(0, ...Object.values(counts));
  const targets = Object.keys(counts)
    .filter((t) => counts[t] === top)
    .sort();
  const victim = targets.length ? ctx.rng.pick(targets) : null;
  const saved = Object.values(choices((r) => r === 'doctor'))[0] ?? null;
  s.lastSaved = saved;
  const lost = new Set<string>();
  if (victim && victim !== saved) {
    if (s.roles[victim] === 'tough' && !s.spent.includes(victim)) s.spent.push(victim);
    else lost.add(victim);
  }
  for (const [sniper, target] of Object.entries(choices((r) => r === 'sniper'))) {
    s.spent.push(sniper);
    // Shooting an innocent costs the sniper's own life, and no doctor can help with that.
    if (!isEvil(s.roles[target])) lost.add(sniper);
    else if (target !== saved) lost.add(target);
  }
  s.order = s.order.filter((id) => !lost.has(id));
  // In seat order, so the list does not say who was shot by whom.
  for (const player of Object.keys(s.roles))
    if (lost.has(player))
      s.log.push({ day: s.round, kind: 'killed', player, ...(c.revealRoles && { role: s.roles[player] }) });
  if (!lost.size) s.log.push({ day: s.round, kind: victim ? 'saved' : 'quiet' });
  if (concluded(s)) return;
  s.readyToVote = [];
  enter(s, 'day', c.daySeconds, ctx);
}
function startVote(s: State, c: Config, ctx: GameContext) {
  s.votes = {};
  enter(s, 'vote', c.voteSeconds, ctx);
}
function verdict(s: State, c: Config, ctx: GameContext) {
  const out = plurality(s.votes);
  const condemned = out && out !== SKIP ? out : null;
  if (condemned) {
    s.order = s.order.filter((id) => id !== condemned);
    s.log.push({
      day: s.round,
      kind: 'voted-out',
      player: condemned,
      ...(c.revealRoles && { role: s.roles[condemned] }),
    });
  } else s.log.push({ day: s.round, kind: 'no-verdict' });
  record(s, { events: s.log.filter((e) => e.day === s.round), votes: s.votes });
  s.history.at(-1)!.scores = {};
  if (condemned && s.roles[condemned] === 'jester') return end(s, 'jester', [condemned]);
  if (concluded(s)) return;
  enter(s, 'verdict', 12, ctx);
}
function concluded(s: State): boolean {
  const alive = s.order.map((id) => s.roles[id]);
  const evil = alive.filter(isEvil).length;
  const side = (m: boolean) =>
    Object.keys(s.roles).filter((id) => s.roles[id] !== 'jester' && isEvil(s.roles[id]) === m);
  if (evil === 0) end(s, 'town', side(false));
  else if (evil * 2 >= alive.length) end(s, 'mafia', side(true));
  else return false;
  return true;
}
function end(s: State, outcome: string, winners: string[]) {
  for (const id of winners) addScore(s, id, s.order.includes(id) ? 30 : 20);
  finish(s, outcome, winners);
}
