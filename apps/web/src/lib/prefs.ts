import { create } from 'zustand';
import { isLocale, localeDirection, type Locale } from '@wanger/shared';

export interface Prefs {
  locale: Locale;
  theme: 'system' | 'light' | 'dark';
  reducedMotion: boolean;
  sound: boolean;
  vibration: boolean;
}
const KEY = 'wanger.prefs';
/** An invitation names its language, which beats guessing from the browser. */
function linkLocale(): Locale | null {
  const l = new URLSearchParams(location.search).get('l');
  return isLocale(l) ? l : null;
}
function load(): Prefs {
  let saved: Partial<Prefs> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>;
  } catch {
    // Storage can be blocked; defaults still work for this visit.
  }
  return {
    locale: isLocale(saved.locale) ? saved.locale : (linkLocale() ?? (/^fa/i.test(navigator.language) ? 'fa' : 'en')),
    theme: saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : 'system',
    reducedMotion: saved.reducedMotion === true,
    sound: saved.sound !== false,
    vibration: saved.vibration !== false,
  };
}
export const usePrefs = create<Prefs>(load);

const darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
export function applyPrefs(p: Prefs = usePrefs.getState()): void {
  const root = document.documentElement;
  root.lang = p.locale;
  root.dir = localeDirection(p.locale);
  root.dataset.theme = p.theme === 'dark' || (p.theme === 'system' && darkQuery?.matches) ? 'dark' : 'light';
  if (p.reducedMotion) root.dataset.motion = 'reduced';
  else delete root.dataset.motion;
}
usePrefs.subscribe((p) => {
  applyPrefs(p);
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // See above.
  }
});
darkQuery?.addEventListener('change', () => applyPrefs());
