import { AppError } from '@wanger/shared';

/**
 * Pure tournament scheduling. Matches reference the match feeding each slot, so
 * advancing is a matter of copying a result forward.
 */
export type TournamentFormat = 'single-elimination' | 'double-elimination' | 'round-robin';
export interface MatchSlot {
  entrant: string | null;
  from: { match: string; take: 'winner' | 'loser' } | null;
}
export interface Match {
  id: string;
  bracket: 'main' | 'losers' | 'final';
  round: number;
  slots: [MatchSlot, MatchSlot];
  /** `draw` only occurs in round robin. */
  winner: string | 'draw' | null;
  score: [number, number] | null;
  /** True when a slot can never be filled; the other entrant walks over. */
  bye: boolean;
}

const seat = (entrant: string | null): MatchSlot => ({ entrant, from: null });
const feed = (match: string, take: 'winner' | 'loser' = 'winner'): MatchSlot => ({
  entrant: null,
  from: { match, take },
});
const match = (id: string, bracket: Match['bracket'], round: number, a: MatchSlot, b: MatchSlot): Match => ({
  id,
  bracket,
  round,
  slots: [a, b],
  winner: null,
  score: null,
  bye: false,
});

/** Standard seeding: 1 meets 2 only in the final. */
export function seedOrder(size: number): number[] {
  let order = [0];
  while (order.length < size) order = order.flatMap((s) => [s, order.length * 2 - 1 - s]);
  return order;
}

export function buildTournament(format: TournamentFormat, entrants: readonly string[]): Match[] {
  if (entrants.length < 2) throw new AppError('NOT_ENOUGH_PLAYERS', 409, { min: 2 });
  if (format === 'round-robin') return roundRobin(entrants);
  const size = 2 ** Math.ceil(Math.log2(entrants.length));
  const order = seedOrder(size);
  const rounds: Match[][] = [[]];
  for (let i = 0; i < size; i += 2) {
    rounds[0]!.push(
      match(`M1-${i / 2 + 1}`, 'main', 1, seat(entrants[order[i]!] ?? null), seat(entrants[order[i + 1]!] ?? null)),
    );
  }
  while (rounds.at(-1)!.length > 1) {
    const prev = rounds.at(-1)!;
    const r = rounds.length + 1;
    rounds.push(
      Array.from({ length: prev.length / 2 }, (_, i) =>
        match(`M${r}-${i + 1}`, 'main', r, feed(prev[2 * i]!.id), feed(prev[2 * i + 1]!.id)),
      ),
    );
  }
  const all = rounds.flat();
  if (format === 'double-elimination' && size > 2) {
    let r = 1;
    let losers = Array.from({ length: size / 4 }, (_, i) =>
      match(`L1-${i + 1}`, 'losers', 1, feed(rounds[0]![2 * i]!.id, 'loser'), feed(rounds[0]![2 * i + 1]!.id, 'loser')),
    );
    all.push(...losers);
    for (let w = 1; w < rounds.length; w++) {
      r++;
      // Reversing the drop-down order delays rematches.
      const drops = [...rounds[w]!].reverse();
      losers = losers.map((l, i) => match(`L${r}-${i + 1}`, 'losers', r, feed(l.id), feed(drops[i]!.id, 'loser')));
      all.push(...losers);
      if (losers.length > 1) {
        r++;
        const prev = losers;
        losers = Array.from({ length: prev.length / 2 }, (_, i) =>
          match(`L${r}-${i + 1}`, 'losers', r, feed(prev[2 * i]!.id), feed(prev[2 * i + 1]!.id)),
        );
        all.push(...losers);
      }
    }
    all.push(match('F1', 'final', 1, feed(rounds.at(-1)![0]!.id), feed(losers[0]!.id)));
  }
  return settleByes(all);
}

function roundRobin(entrants: readonly string[]): Match[] {
  const ids: (string | null)[] = [...entrants];
  if (ids.length % 2) ids.push(null);
  const out: Match[] = [];
  const n = ids.length;
  for (let r = 1; r < n; r++) {
    let k = 0;
    for (let i = 0; i < n / 2; i++) {
      const [a, b] = [ids[i]!, ids[n - 1 - i]!];
      if (a !== null && b !== null) out.push(match(`R${r}-${++k}`, 'main', r, seat(a), seat(b)));
    }
    ids.splice(1, 0, ids.pop()!);
  }
  return out;
}

const decided = (m: Match) => m.winner !== null || m.bye;
/** Fills slots from decided matches and resolves walkovers until nothing changes. */
function settleByes(matches: Match[]): Match[] {
  const byId = new Map(matches.map((m) => [m.id, m]));
  for (let changed = true; changed;) {
    changed = false;
    for (const m of matches) {
      for (const slot of m.slots) {
        if (!slot.from || slot.entrant) continue;
        const source = byId.get(slot.from.match)!;
        if (!decided(source)) continue;
        const entrant =
          slot.from.take === 'winner'
            ? source.winner
            : source.bye
              ? null
              : (source.slots.find((x) => x.entrant !== source.winner)?.entrant ?? null);
        if (entrant) {
          slot.entrant = entrant;
          changed = true;
        }
      }
      if (decided(m)) continue;
      const ready = m.slots.every((x) => !x.from || decided(byId.get(x.from.match)!));
      if (ready && m.slots.some((x) => !x.entrant)) {
        m.bye = true;
        m.winner = m.slots.find((x) => x.entrant)?.entrant ?? null;
        changed = true;
      }
    }
  }
  return matches;
}

export const isPlayable = (m: Match): boolean => !decided(m) && m.slots.every((s) => s.entrant !== null);

/** Returns a new list with the result recorded and winners moved forward. */
export function recordResult(
  format: TournamentFormat,
  matches: readonly Match[],
  id: string,
  score: [number, number],
): Match[] {
  const next = structuredClone(matches) as Match[];
  const m = next.find((x) => x.id === id);
  if (!m) throw new AppError('NOT_FOUND', 404);
  if (!isPlayable(m)) throw new AppError('CONFLICT', 409);
  const draw = score[0] === score[1];
  if (draw && format !== 'round-robin') throw new AppError('VALIDATION', 400, { field: 'score' });
  m.score = score;
  m.winner = draw ? 'draw' : m.slots[score[0] > score[1] ? 0 : 1].entrant;
  return settleByes(next);
}
export const isFinished = (matches: readonly Match[]): boolean => matches.every(decided);

export interface TournamentStanding {
  id: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  diff: number;
  points: number;
  rank: number;
}
export function standings(
  matches: readonly Match[],
  entrants: readonly string[],
  format: TournamentFormat,
  points = { win: 3, draw: 1 },
): TournamentStanding[] {
  const table = entrants.map((id) => {
    const mine = matches.filter((m) => m.score && m.slots.some((s) => s.entrant === id));
    const won = mine.filter((m) => m.winner === id).length;
    const drawn = mine.filter((m) => m.winner === 'draw').length;
    const diff = mine.reduce(
      (sum, m) => sum + (m.slots[0].entrant === id ? m.score![0] - m.score![1] : m.score![1] - m.score![0]),
      0,
    );
    return {
      id,
      played: mine.length,
      won,
      drawn,
      lost: mine.length - won - drawn,
      diff,
      points: won * points.win + drawn * points.draw,
      rank: 0,
    };
  });
  const order = new Map<string, number>();
  if (format !== 'round-robin') {
    // Later elimination ranks higher; the champion is first.
    const weight = (m: Match) => (m.bracket === 'final' ? 1000 : m.round);
    for (const id of entrants) {
      const mine = matches.filter((m) => m.slots.some((s) => s.entrant === id));
      const last = mine.sort((a, b) => weight(b) - weight(a))[0];
      const final = matches.find((m) => m.bracket === 'final') ?? matches.filter((m) => m.bracket === 'main').at(-1)!;
      order.set(id, final.winner === id ? 1e6 : last ? weight(last) : 0);
    }
  }
  table.sort(
    (a, b) =>
      (order.get(b.id) ?? 0) - (order.get(a.id) ?? 0) || b.points - a.points || b.diff - a.diff || b.won - a.won,
  );
  const same = (a: TournamentStanding, b: TournamentStanding) =>
    (order.get(a.id) ?? 0) === (order.get(b.id) ?? 0) && a.points === b.points && a.diff === b.diff && a.won === b.won;
  table.forEach((row, i) => (row.rank = i && same(row, table[i - 1]!) ? table[i - 1]!.rank : i + 1));
  return table;
}
