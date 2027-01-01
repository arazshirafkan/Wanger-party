import type { z } from 'zod';
import type { CategoryId, ContentKind, GameEvent, Locale } from '@wanger/shared';
import type { ConfigFields, ConfigOf } from './config.ts';
import type { Rng } from './rng.ts';

export interface EnginePlayer {
  id: string;
  name: string;
  team: number | null;
}

/** One playable unit of content. All packs, built-in or custom, use this shape. */
export interface ContentItem {
  id: string;
  kind: ContentKind;
  locale: Locale;
  category: string;
  difficulty: number;
  text: string;
  answers: string[];
  options: string[];
  explanation: string;
  /** Youngest suitable age, from the pack. */
  minAge?: number;
}
export interface ContentQuery {
  kind: ContentKind;
  categories?: readonly string[];
  difficulty?: number | null;
  count: number;
  exclude?: readonly string[];
}
/** Implemented outside the engine; game rules never touch the database. */
export interface ContentSource {
  pick(query: ContentQuery, locale: Locale, rng: Rng): ContentItem[];
  /** Picks from a game's own fixed list (melodies, missions), preferring what this room has not had. */
  choose(list: string, ids: readonly string[], count: number, rng: Rng): string[];
  isWord(word: string, locale: Locale): boolean;
}

export { SCREEN } from './screen.ts';

export interface RoundRecord {
  round: number;
  /** Public information only. This is stored and shown to everyone. */
  summary: Record<string, unknown>;
  scores: Record<string, number>;
}

/** Fields every game shares. `step` increases on every phase change. */
export interface BaseState {
  phase: string;
  step: number;
  round: number;
  totalRounds: number;
  deadline: number | null;
  order: string[];
  scores: Record<string, number>;
  teamScores: Record<string, number> | null;
  history: RoundRecord[];
  finished: boolean;
  /** Set for games decided by a side or by survival instead of points. */
  winners: string[] | null;
  outcome: string | null;
}

export interface GameContext {
  now: number;
  rng: Rng;
  content: ContentSource;
  locale: Locale;
  players: readonly EnginePlayer[];
  /** Broadcast a small increment to every client instead of a full snapshot. */
  emit(event: GameEvent): void;
}
export interface ActionContext extends GameContext {
  playerId: string;
  isHost: boolean;
}

export type PlayMode = 'online' | 'shared-device';
export type CompetitionType = 'individual' | 'team' | 'cooperative';

export interface GameDefinition<F extends ConfigFields = ConfigFields, S extends BaseState = BaseState, A = unknown> {
  id: string;
  /** Bump when saved states become incompatible. */
  version: number;
  categoryId: CategoryId;
  tags: string[];
  minPlayers: number;
  maxPlayers: number;
  teams: 'none' | 'optional' | 'required';
  competition: CompetitionType;
  modes: PlayMode[];
  minAge: number;
  energy: 1 | 2 | 3;
  fields: F;
  action: z.ZodType<A>;
  /** Phases that count as the pause between rounds. */
  roundEndPhases: string[];
  /** Estimated length, used by Random Party Night. */
  minutes(config: ConfigOf<F>, players: number): number;
  /** Config tuned to fit a time budget. */
  fit?(minutes: number, players: number): Partial<ConfigOf<F>>;
  init(config: ConfigOf<F>, ctx: GameContext): S;
  /** Mutates a private draft, or throws AppError to refuse the action. */
  act(state: S, action: A, config: ConfigOf<F>, ctx: ActionContext): void;
  /** Deadline reached, or the host skipped ahead. */
  timeout(state: S, config: ConfigOf<F>, ctx: GameContext): void;
  /** Player is already removed from `order`. */
  leave(state: S, playerId: string, config: ConfigOf<F>, ctx: GameContext): void;
  /**
   * What one seat may know. This is the only path from state to client.
   * `viewer` can also be SCREEN, a display the whole group looks at: it must get
   * only what every player may see.
   */
  view(state: S, viewer: string, config: ConfigOf<F>): unknown;
  pending(state: S, config: ConfigOf<F>): string[];
  /** Hide scores while they would leak information. */
  hideScores?(state: S): boolean;
}

// The registry stores games with different type parameters side by side.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGame = GameDefinition<any, any, any>;

export const defineGame = <F extends ConfigFields, S extends BaseState, A>(
  game: GameDefinition<F, S, A>,
): GameDefinition<F, S, A> => game;
