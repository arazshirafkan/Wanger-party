import i18next from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import type { Locale } from '@wanger/shared';
import { ApiError } from './api.ts';
import { usePrefs } from './prefs.ts';

const load: Record<Locale, () => Promise<{ default: object }>> = {
  en: () => import('../i18n/en.ts'),
  fa: () => import('../i18n/fa.ts'),
};
async function ensure(locale: Locale) {
  if (!i18next.hasResourceBundle(locale, 'translation'))
    i18next.addResourceBundle(locale, 'translation', (await load[locale]()).default);
}

export async function initI18n(): Promise<void> {
  const { locale } = usePrefs.getState();
  await i18next.use(initReactI18next).init({
    lng: locale,
    fallbackLng: false,
    resources: {},
    interpolation: { escapeValue: false },
    returnNull: false,
    // A missing text is a bug. The end-to-end tests fail on any console error.
    saveMissing: true,
    missingKeyHandler: (_, __, key) => console.error(`Missing translation: ${key}`),
  });
  await ensure(locale);
  await i18next.changeLanguage(locale);
  usePrefs.subscribe((p, before) => {
    if (p.locale === before.locale) return;
    void ensure(p.locale).then(() => i18next.changeLanguage(p.locale));
  });
}

/** `t` plus locale-aware formatting, so no component calls Intl by itself. */
export function useT() {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === 'fa' ? 'fa' : 'en';
  const n = (v: number, o?: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, o).format(v);
  const date = (v: string | Date, o: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) =>
    new Intl.DateTimeFormat(locale, o).format(new Date(v));
  const clock = (s: number) => (s < 60 ? n(s) : `${n(Math.floor(s / 60))}:${n(s % 60, { minimumIntegerDigits: 2 })}`);
  const list = (items: string[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(items);
  /** Topic names. Packs added by an administrator can use topics that have no translation. */
  const topic = (id: string) => (i18n.exists(`option.${id}`) ? t(`option.${id}`) : id);
  const error = (e: unknown): string => {
    if (!(e instanceof ApiError)) return t('error.INTERNAL');
    const field = e.params.field;
    if (e.code === 'VALIDATION' && typeof field === 'string' && i18n.exists(`invalid.${field}`))
      return t(`invalid.${field}`);
    return t(`error.${e.code}`, e.params);
  };
  return { t, i18n, locale, n, date, clock, list, topic, error };
}
