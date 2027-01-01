import { lazy, type ComponentType } from 'react';
import type { GameProps } from './kit.tsx';

type Ui = ComponentType<GameProps<never>>;
const ui = (load: () => Promise<{ default: unknown }>) => lazy(load as () => Promise<{ default: Ui }>);

/** One screen per engine game. A test checks that none is missing. */
export const GAME_UI: Record<string, Ui> = {
  'name-place-animal-thing': ui(() => import('./name-place.tsx')),
  mafia: ui(() => import('./mafia.tsx')),
  charades: ui(() => import('./charades.tsx')),
  'twenty-questions': ui(() => import('./twenty-questions.tsx')),
  'general-knowledge': ui(() => import('./general-knowledge.tsx')),
  'word-chain': ui(() => import('./word-chain.tsx')),
  'guess-the-song': ui(() => import('./guess-the-song.tsx')),
  'sketch-guess': ui(() => import('./sketch-guess.tsx')),
  'who-am-i': ui(() => import('./who-am-i.tsx')),
  'would-you-rather': ui(() => import('./would-you-rather.tsx')),
  'memory-cards': ui(() => import('./memory-cards.tsx')),
  'rock-paper-scissors': ui(() => import('./rock-paper-scissors.tsx')),
  'truth-or-lie': ui(() => import('./truth-or-lie.tsx')),
  'five-second-challenge': ui(() => import('./five-second.tsx')),
  'mystery-mission': ui(() => import('./mystery-mission.tsx')),
  'code-breaking': ui(() => import('./code-breaking.tsx')),
  'dots-and-boxes': ui(() => import('./dots-and-boxes.tsx')),
  'haft-khabis': ui(() => import('./haft-khabis.tsx')),
  'chain-story': ui(() => import('./chain-story.tsx')),
};
/** Nothing on screen is private, so a shared device needs no curtain between players. */
export const OPEN_GAMES = new Set(['memory-cards', 'dots-and-boxes', 'word-chain', 'five-second-challenge']);
/** Phases where the whole group looks at one screen together. */
export const OPEN_PHASES: Record<string, string[]> = {
  mafia: ['day', 'verdict'],
  'name-place-animal-thing': ['review', 'summary'],
  'code-breaking': ['reveal'],
  'haft-khabis': ['round-end'],
  'chain-story': ['credits'],
  // The drawer keeps the pen while others call out guesses and type them under their own name.
  'sketch-guess': ['drawing', 'reveal'],
};
/** Ends when one side wins, so a number of rounds would be made up. */
export const OPEN_ENDED = new Set(['mafia', 'word-chain']);
/** Each new phase shows something secret again, even to whoever is still holding the device. */
export const COVER_EACH_PHASE = new Set(['mafia']);
