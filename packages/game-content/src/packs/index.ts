import type { ContentKind, Locale } from '@wanger/shared';
import type { ContentItem } from '@wanger/game-engine';
import { partyEn } from './party.en.ts';
import { partyFa } from './party.fa.ts';
import { triviaEn } from './trivia.en.ts';
import { triviaFa } from './trivia.fa.ts';

export interface BuiltinPack {
  slug: string;
  kind: ContentKind;
  locale: Locale;
  name: string;
  minAge: number;
  items: ContentItem[];
}
const NAMES: Record<Locale, Record<ContentKind, string>> = {
  en: { trivia: 'General knowledge', act: 'Charades prompts', secret: 'Secret things', character: 'Characters', dilemma: 'Would you rather', five: 'Five-second prompts', draw: 'Words to draw' },
  fa: { trivia: 'اطلاعات عمومی', act: 'پانتومیم', secret: 'چیزهای مخفی', character: 'شخصیت‌ها', dilemma: 'این یا آن', five: 'چالش پنج ثانیه', draw: 'کلمه‌های نقاشی' },
};
const split = (s: string) => s.split(';').map((x) => x.trim());

function parse(kind: ContentKind, line: string): Omit<ContentItem, 'id' | 'kind' | 'locale'> {
  const f = line.split('|').map((x) => x.trim());
  const base = { category: 'general', difficulty: 1, answers: [] as string[], options: [] as string[], explanation: '' };
  /** Only the explanation of a trivia question may be empty. */
  const fields = (count: number, optional = count) => {
    if (f.length !== count || f.slice(0, optional).some((x) => !x)) throw new Error(`malformed ${kind} line: ${line}`);
  };
  switch (kind) {
    case 'trivia':
      fields(8, 7);
      return { category: f[0]!, difficulty: Number(f[1]), text: f[2]!, answers: [f[3]!], options: f.slice(3, 7), explanation: f[7]! };
    case 'act':
      fields(3);
      return { ...base, category: f[0]!, difficulty: Number(f[1]), text: f[2]! };
    case 'secret': {
      fields(2);
      const [text, ...answers] = split(f[1]!);
      return { ...base, category: f[0]!, text: text!, answers };
    }
    case 'character': {
      fields(5);
      const [text, ...answers] = split(f[1]!);
      // Clues travel in `options`.
      return { ...base, category: f[0]!, text: text!, answers, options: f.slice(2) };
    }
    case 'dilemma':
      fields(2);
      return { ...base, text: f.join(' / '), options: f };
    case 'five':
      fields(1);
      return { ...base, text: f[0]! };
    case 'draw': {
      fields(2);
      const [text, ...answers] = split(f[1]!);
      return { ...base, difficulty: Number(f[0]), text: text!, answers };
    }
  }
}
const build = (kind: ContentKind, locale: Locale, source: string): BuiltinPack => ({
  slug: `core-${kind}-${locale}`,
  kind,
  locale,
  name: NAMES[locale][kind],
  minAge: 6,
  items: source.trim().split('\n').map((line, i) => ({ id: `core-${kind}-${locale}-${i + 1}`, kind, locale, ...parse(kind, line) })),
});

export const BUILTIN_PACKS: BuiltinPack[] = (['en', 'fa'] as const).flatMap((locale) => {
  const party = locale === 'en' ? partyEn : partyFa;
  return [
    build('trivia', locale, locale === 'en' ? triviaEn : triviaFa),
    ...(Object.keys(party) as (keyof typeof party)[]).map((kind) => build(kind, locale, party[kind])),
  ];
});
