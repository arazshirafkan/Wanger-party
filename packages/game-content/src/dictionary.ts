import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { containsBlockedText, letterCount, normalizeAnswer, type Locale } from '@wanger/shared';

/**
 * Server-only word lists: `word-list` (MIT) for English and the Lilak spelling
 * dictionary via `dictionary-fa` (Apache-2.0) for Persian. Loaded on first use.
 */
const cache = new Map<Locale, Set<string>>();

/** Directory override lets the production bundle ship the two data files. */
function read(file: string, packageName: string, packageFile: string): string {
  const dir = process.env.WANGER_DICTIONARY_DIR;
  if (dir) return readFileSync(`${dir}/${file}`, 'utf8');
  return readFileSync(join(dirname(createRequire(import.meta.url).resolve(packageName)), packageFile), 'utf8');
}
function load(locale: Locale): Set<string> {
  let words = cache.get(locale);
  if (!words) {
    const lines =
      locale === 'en'
        ? read('words.en.txt', 'word-list', 'words.txt').split('\n')
        : // Hunspell format: first line is a count, affix flags follow a slash.
          read('words.fa.dic', 'dictionary-fa', 'index.dic')
            .split('\n')
            .slice(1)
            .map((l) => l.split(/[/\t ]/)[0]!);
    words = new Set(lines.map(normalizeAnswer).filter(Boolean));
    cache.set(locale, words);
  }
  return words;
}
export function isDictionaryWord(word: string, locale: Locale): boolean {
  if (/\s/.test(word.trim()) || containsBlockedText(word)) return false;
  const script = locale === 'fa' ? /\p{Script=Arabic}/u : /\p{Script=Latin}/u;
  if (!script.test(word)) return false;
  return letterCount(word) >= 2 && load(locale).has(normalizeAnswer(word));
}
export const preloadDictionaries = () => (['en', 'fa'] as const).forEach(load);
