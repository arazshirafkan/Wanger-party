import { AppError, type ErrorCode } from '@wanger/shared';
import type { BaseState, ContentItem, ContentQuery, GameContext } from './types.ts';

export const fail = (code: ErrorCode, params?: Record<string, string | number>): never => {
  throw new AppError(code, 400, params);
};
export function need(condition: unknown, code: ErrorCode): asserts condition {
  if (!condition) fail(code);
}
export const inPhase = (s: BaseState, ...phases: string[]) => need(phases.includes(s.phase), 'WRONG_PHASE');

export function baseState(
  ctx: GameContext,
  totalRounds: number,
  opts: { teams?: boolean; shuffle?: boolean } = {},
): BaseState {
  const ids = ctx.players.map((p) => p.id);
  const teams = opts.teams ? [...new Set(ctx.players.map((p) => p.team).filter((t) => t !== null))].sort() : null;
  return {
    phase: 'init',
    step: 0,
    round: 1,
    totalRounds,
    deadline: null,
    order: opts.shuffle === false ? ids : ctx.rng.shuffle(ids),
    scores: Object.fromEntries(ids.map((id) => [id, 0])),
    teamScores: teams && Object.fromEntries(teams.map((t) => [String(t), 0])),
    history: [],
    finished: false,
    winners: null,
    outcome: null,
  };
}

export function enter(s: BaseState, phase: string, seconds: number | null, ctx: GameContext): void {
  s.phase = phase;
  s.step += 1;
  s.deadline = seconds === null ? null : ctx.now + Math.round(seconds * 1000);
}
export function finish(s: BaseState, outcome: string | null = null, winners: string[] | null = null): void {
  s.phase = 'final';
  s.step += 1;
  s.deadline = null;
  s.finished = true;
  s.outcome = outcome;
  s.winners = winners;
}
export const addScore = (s: BaseState, id: string, points: number): void => {
  if (id in s.scores) s.scores[id] = Math.max(0, s.scores[id]! + points);
};
export const addTeamScore = (s: BaseState, team: number, points: number): void => {
  const k = String(team);
  if (s.teamScores && k in s.teamScores) s.teamScores[k] = Math.max(0, s.teamScores[k]! + points);
};
export function record(s: BaseState, summary: Record<string, unknown>): void {
  s.history.push({ round: s.round, summary, scores: { ...(s.teamScores ?? s.scores) } });
}
/** Next id in `order` after `current` that satisfies `ok`; may return `current` itself. */
export function nextPlayer(
  order: readonly string[],
  current: string | null,
  ok: (id: string) => boolean = () => true,
): string | null {
  const at = current === null ? -1 : order.indexOf(current);
  for (let i = 1; i <= order.length; i++) {
    const id = order[(at + i) % order.length]!;
    if (ok(id)) return id;
  }
  return null;
}
export const without = <T>(items: readonly T[], item: T): T[] => items.filter((x) => x !== item);
export const isActive = (s: BaseState, id: string): boolean => s.order.includes(id);
export const everyone = (s: BaseState, record: Record<string, unknown>, ids: readonly string[] = s.order): boolean =>
  ids.every((id) => id in record);
export const tally = (votes: Record<string, string>): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const v of Object.values(votes)) out[v] = (out[v] ?? 0) + 1;
  return out;
};
/** The single most-voted option, or null on a tie or no votes. */
export function plurality(votes: Record<string, string>): string | null {
  const sorted = Object.entries(tally(votes)).sort((a, b) => b[1] - a[1]);
  if (!sorted.length || (sorted[1] && sorted[1][1] === sorted[0]![1])) return null;
  return sorted[0]![0];
}
/** Draws content, relaxing difficulty before giving up. */
export function draw(ctx: GameContext, query: ContentQuery): ContentItem[] {
  let items = ctx.content.pick(query, ctx.locale, ctx.rng);
  if (items.length < query.count && query.difficulty) {
    const have = items.map((i) => i.id);
    items = items.concat(
      ctx.content.pick(
        { ...query, difficulty: null, count: query.count - items.length, exclude: [...(query.exclude ?? []), ...have] },
        ctx.locale,
        ctx.rng,
      ),
    );
  }
  if (!items.length) fail('NO_CONTENT');
  return items;
}
export const DIFFICULTIES = ['any', 'easy', 'medium', 'hard'] as const;
export const difficultyLevel = (d: (typeof DIFFICULTIES)[number]): number | null =>
  d === 'any' ? null : DIFFICULTIES.indexOf(d);
