/**
 * Language-aware comparison helpers. They are used for answer checking only;
 * the original text is always what gets displayed.
 */
const PERSIAN_MAP: Record<string, string> = {
  ي: 'ی',
  ى: 'ی',
  ئ: 'ی',
  ك: 'ک',
  ة: 'ه',
  ۀ: 'ه',
  أ: 'ا',
  إ: 'ا',
  آ: 'ا',
  ٱ: 'ا',
  ؤ: 'و',
};

export function foldText(input: string): string {
  let s = input.normalize('NFKC').toLowerCase();
  s = s.replace(/[يىئكةۀأإآٱؤ]/g, (c) => PERSIAN_MAP[c] ?? c);
  s = s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  s = s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  // Decompose Latin accents, then drop every combining mark (also Arabic harakat) and tatweel.
  s = s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ـ/g, '');
  return s;
}

/** Removes everything except letters and digits, plus leading English articles. */
export function normalizeAnswer(input: string): string {
  return foldText(input)
    .replace(/^\s*(the|an|a)\s+/, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length]!;
}

/** True when a guess matches, allowing small typos that scale with word length. */
export function answersMatch(guess: string, answers: readonly string[]): boolean {
  const g = normalizeAnswer(guess);
  if (!g) return false;
  return answers.some((answer) => {
    const a = normalizeAnswer(answer);
    if (g === a) return true;
    // Numbers must be exact: "1989" is not a typo for "1979".
    if (/\d/.test(a) || /\d/.test(g)) return false;
    const allowed = a.length >= 9 ? 2 : a.length >= 5 ? 1 : 0;
    if (Math.abs(a.length - g.length) > allowed) return false;
    return allowed > 0 && editDistance(g, a) <= allowed;
  });
}

const letters = (s: string) => foldText(s).replace(/[^\p{L}]/gu, '');
export const firstLetter = (s: string): string => [...letters(s)][0] ?? '';
export const lastLetter = (s: string): string => [...letters(s)].at(-1) ?? '';
export const letterCount = (s: string): number => [...letters(s)].length;

/** Strips control and bidi-override characters that can be used to spoof names. */
export const cleanText = (s: string): string =>
  s
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
