import type { Locale } from '@wanger/shared';

/** Letters that start enough everyday words to make a fair round. */
export const ROUND_LETTERS: Record<Locale, string[]> = {
  en: [...'ABCDEFGHIJKLMNOPRSTW'],
  fa: [...'ابپتجچحخدرزسشعفقکگلمنوهی'],
};
