import { describe, expect, it } from 'vitest';
import {
  buildTournament,
  compatibleGames,
  GAMES,
  getGame,
  isFinished,
  isPlayable,
  planPartyNight,
  recordResult,
  Rng,
  standings,
  type TournamentFormat,
} from '@wanger/game-engine';
import { partyNightSchema } from '@wanger/shared';

const names = (n: number) => Array.from({ length: n }, (_, i) => `e${i + 1}`);
/** Plays every match; the lower-numbered entrant wins. */
function play(format: TournamentFormat, n: number) {
  let matches = buildTournament(format, names(n));
  let played = 0;
  for (let next = matches.find(isPlayable); next; next = matches.find(isPlayable)) {
    const [a, b] = next.slots.map((s) => Number(s.entrant!.slice(1))) as [number, number];
    matches = recordResult(format, matches, next.id, a < b ? [2, 0] : [0, 2]);
    played++;
  }
  return { matches, played };
}

describe('tournaments', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 11, 16, 32])('single elimination with %i entrants plays n-1 matches', (n) => {
    const { matches, played } = play('single-elimination', n);
    expect(played).toBe(n - 1);
    expect(isFinished(matches)).toBe(true);
    const table = standings(matches, names(n), 'single-elimination');
    expect(table[0]!.id).toBe('e1');
    expect(table[1]!.id).toBe('e2');
  });
  it.each([3, 4, 5, 6, 8, 13, 16])(
    'double elimination with %i entrants: everyone but the champion loses twice',
    (n) => {
      const { matches, played } = play('double-elimination', n);
      expect(isFinished(matches)).toBe(true);
      // One final without a bracket reset: 2n-2 matches.
      expect(played).toBe(2 * n - 2);
      const table = standings(matches, names(n), 'double-elimination');
      expect(table[0]!.id).toBe('e1');
      for (const row of table.slice(2)) expect(row.lost).toBe(2);
    },
  );
  it.each([2, 3, 4, 5, 8])('round robin with %i entrants: every pair meets once', (n) => {
    const { matches, played } = play('round-robin', n);
    expect(played).toBe((n * (n - 1)) / 2);
    expect(
      new Set(
        matches.map((m) =>
          m.slots
            .map((s) => s.entrant)
            .sort()
            .join(),
        ),
      ).size,
    ).toBe(played);
    expect(standings(matches, names(n), 'round-robin').map((r) => r.id)).toEqual(names(n));
  });
  it('allows draws in round robin only and never records twice', () => {
    const rr = buildTournament('round-robin', names(2));
    const done = recordResult('round-robin', rr, rr[0]!.id, [1, 1]);
    expect(standings(done, names(2), 'round-robin').map((r) => [r.points, r.rank])).toEqual([
      [1, 1],
      [1, 1],
    ]);
    expect(() => recordResult('round-robin', done, rr[0]!.id, [2, 0])).toThrow();
    const se = buildTournament('single-elimination', names(2));
    expect(() => recordResult('single-elimination', se, se[0]!.id, [1, 1])).toThrow();
  });
});

describe('party night', () => {
  it('only plans games that fit the group, within the time', () => {
    for (let players = 2; players <= 20; players += 3)
      for (const minutes of [10, 45, 120])
        for (let i = 0; i < 10; i++) {
          const input = partyNightSchema.parse({ players, minutes });
          const plan = planPartyNight(GAMES, input, new Rng(Rng.seed()));
          expect(plan.length).toBeGreaterThan(0);
          expect(plan.reduce((sum, g) => sum + g.minutes + 1, 0)).toBeLessThanOrEqual(minutes);
          expect(new Set(plan.map((g) => g.gameId)).size).toBe(plan.length);
          for (const { gameId } of plan) {
            const g = getGame(gameId)!;
            expect(g.minPlayers).toBeLessThanOrEqual(players);
            expect(g.maxPlayers).toBeGreaterThanOrEqual(players);
          }
        }
  });
  it('respects age, competition type and category', () => {
    const input = partyNightSchema.parse({ players: 6, minutes: 60, minAge: 6, competition: 'team' });
    expect(compatibleGames(GAMES, input).map((g) => g.id)).toEqual(['charades']);
    expect(compatibleGames(GAMES, { ...input, competition: 'any' }).some((g) => g.minAge > 6)).toBe(false);
    expect(planPartyNight(GAMES, { ...input, categories: ['card-games'] }, new Rng([1, 2, 3, 4]))).toEqual([]);
  });
});
