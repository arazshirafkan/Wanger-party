import { foldText } from './text.ts';

/**
 * A deliberately small first-line filter for player-written text. It is not a
 * replacement for reporting and human moderation (see docs/security).
 * Whole-word matching avoids blocking innocent words that contain a fragment.
 */
const BLOCKED = [
  'fuck',
  'fucker',
  'fucking',
  'motherfucker',
  'shit',
  'bullshit',
  'bitch',
  'cunt',
  'asshole',
  'dick',
  'cock',
  'pussy',
  'whore',
  'slut',
  'faggot',
  'nigger',
  'nigga',
  'retard',
  'rape',
  'rapist',
  'porn',
  'porno',
  'blowjob',
  'dildo',
  'bastard',
  'wanker',
  'twat',
  'کیر',
  'کیری',
  'کس',
  'کسکش',
  'کون',
  'کونی',
  'جنده',
  'گاییدم',
  'گاییدن',
  'لاشی',
  'حرومزاده',
  'حرامزاده',
  'مادرجنده',
  'کوس',
  'پورن',
  'فاحشه',
  'دیوث',
  'بیناموس',
  'گوه',
];
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };
const blocked = new Set(BLOCKED.map((w) => foldText(w)));
/** In Persian «کس» also means "person"; only block it standing entirely alone. */
const AMBIGUOUS = new Set(['کس', 'کون'].map(foldText));

export function containsBlockedText(input: string): boolean {
  const folded = foldText(input).replace(/\u200c/g, '');
  const words = folded.split(/[^\p{L}\p{N}@$]+/u).filter(Boolean);
  return words.some((word) => {
    if (AMBIGUOUS.has(word)) return words.length === 1;
    if (blocked.has(word)) return true;
    if (!/[a-z]/.test(word)) return false;
    return blocked.has(word.replace(/[013457@$]/g, (c) => LEET[c] ?? c));
  });
}
