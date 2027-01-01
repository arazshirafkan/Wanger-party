import type { AnyGame } from './core/types.ts';
import { chainStory } from './games/chain-story.ts';
import { charades } from './games/charades.ts';
import { codeBreaking } from './games/code-breaking.ts';
import { dotsAndBoxes } from './games/dots-and-boxes.ts';
import { fiveSecond } from './games/five-second.ts';
import { generalKnowledge } from './games/general-knowledge.ts';
import { guessTheSong } from './games/guess-the-song.ts';
import { haftKhabis } from './games/haft-khabis.ts';
import { mafia } from './games/mafia.ts';
import { memoryCards } from './games/memory-cards.ts';
import { mysteryMission } from './games/mystery-mission.ts';
import { namePlace } from './games/name-place.ts';
import { rockPaperScissors } from './games/rock-paper-scissors.ts';
import { sketchGuess } from './games/sketch-guess.ts';
import { truthOrLie } from './games/truth-or-lie.ts';
import { twentyQuestions } from './games/twenty-questions.ts';
import { whoAmI } from './games/who-am-i.ts';
import { wordChain } from './games/word-chain.ts';
import { wouldYouRather } from './games/would-you-rather.ts';

/** A game is playable only if it is listed here. */
export const GAMES: readonly AnyGame[] = [
  namePlace,
  mafia,
  charades,
  twentyQuestions,
  generalKnowledge,
  wordChain,
  guessTheSong,
  sketchGuess,
  whoAmI,
  wouldYouRather,
  memoryCards,
  rockPaperScissors,
  truthOrLie,
  fiveSecond,
  mysteryMission,
  codeBreaking,
  dotsAndBoxes,
  haftKhabis,
  chainStory,
];
const byId = new Map(GAMES.map((g) => [g.id, g]));
export const getGame = (id: string): AnyGame | undefined => byId.get(id);
