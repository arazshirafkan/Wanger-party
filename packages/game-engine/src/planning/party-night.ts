import type { PartyNightInput } from '@wanger/shared';
import { defaultConfig } from '../core/config.ts';
import type { Rng } from '../core/rng.ts';
import type { AnyGame } from '../core/types.ts';

export interface PlannedGame {
  gameId: string;
  minutes: number;
}
const LOBBY_MINUTES = 1;

/** Games that fit the group. Teams need at least two players each. */
export function compatibleGames(games: readonly AnyGame[], input: PartyNightInput): AnyGame[] {
  return games.filter(
    (g) =>
      input.players >= g.minPlayers &&
      input.players <= g.maxPlayers &&
      g.minAge <= input.minAge &&
      (input.competition === 'any' || g.competition === input.competition) &&
      (!input.categories.length || input.categories.includes(g.categoryId)),
  );
}

/**
 * Builds a running order within the time budget. Energy preference weights the
 * choice, and consecutive games from one category are avoided when possible.
 */
export function planPartyNight(games: readonly AnyGame[], input: PartyNightInput, rng: Rng): PlannedGame[] {
  const pool = compatibleGames(games, input);
  if (!pool.length) return [];
  const slot = Math.min(20, Math.max(5, Math.round(input.minutes / Math.max(2, Math.min(5, pool.length)))));
  const weighted = rng
    .shuffle(pool)
    .map((g) => ({ g, w: Math.abs(g.energy - input.energy) + rng.next() * 1.2 }))
    .sort((a, b) => a.w - b.w)
    .map((x) => x.g);
  const plan: PlannedGame[] = [];
  const queue = [...weighted];
  let left = input.minutes;
  while (queue.length && left >= 4 && plan.length < 8) {
    const last = plan.at(-1) && games.find((g) => g.id === plan.at(-1)!.gameId);
    let i = queue.findIndex((g) => g.categoryId !== last?.categoryId);
    if (i < 0) i = 0;
    const [game] = queue.splice(i, 1);
    const budget = Math.min(slot, left - LOBBY_MINUTES);
    const minutes = estimate(game!, budget, input.players);
    if (minutes + LOBBY_MINUTES > left) continue;
    plan.push({ gameId: game!.id, minutes });
    left -= minutes + LOBBY_MINUTES;
  }
  return plan;
}

/** Settings that make a game last roughly `minutes`. */
export function fittedConfig(game: AnyGame, minutes: number, players: number): Record<string, unknown> {
  return { ...defaultConfig(game.fields), ...game.fit?.(minutes, players) };
}
export const estimate = (game: AnyGame, minutes: number, players: number): number =>
  Math.max(1, game.minutes(fittedConfig(game, minutes, players), players));
