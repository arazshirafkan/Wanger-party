/**
 * Draws the link previews and app icons from the same colours and fonts as the site.
 * The results are committed; run `pnpm images` only after changing the logo or these texts.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const web = (p: string) => fileURLToPath(new URL(`../apps/web/${p}`, import.meta.url));
const font = (p: string) => `data:font/woff2;base64,${readFileSync(web(`node_modules/${p}`)).toString('base64')}`;
const mark = `<path d="M12 18l9 27 11-20 11 20 9-27" fill="none" stroke="#10222b" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="13" r="5" fill="#ffc53d"/>`;
const faces = `
  @font-face { font-family: L; src: url(${font('@fontsource/lalezar/files/lalezar-latin-400-normal.woff2')}); unicode-range: U+0-2FF; }
  @font-face { font-family: L; src: url(${font('@fontsource/lalezar/files/lalezar-arabic-400-normal.woff2')}); unicode-range: U+600-6FF, U+200C; }
  @font-face { font-family: V; src: url(${font('@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2')}); font-weight: 100 900; unicode-range: U+600-6FF, U+200C; }
  @font-face { font-family: V; src: url(${font('@fontsource-variable/vazirmatn/files/vazirmatn-latin-wght-normal.woff2')}); font-weight: 100 900; unicode-range: U+0-2FF; }`;

const pieces: [string, string, string][] = [
  ['#ffc53d', '#b27d00', '<path d="M50 20l9 19 21 3-15 15 4 21-19-10-19 10 4-21-15-15 21-3z" fill="#10222b"/>'],
  [
    '#55cfbd',
    '#128674',
    '<path d="M50 78C14 54 22 26 38 26c7 0 11 5 12 9 1-4 5-9 12-9 16 0 24 28-12 52z" fill="#10222b"/>',
  ],
  [
    '#c6a0f0',
    '#7f4fb5',
    '<g fill="#10222b"><circle cx="30" cy="30" r="8"/><circle cx="70" cy="30" r="8"/><circle cx="50" cy="50" r="8"/><circle cx="30" cy="70" r="8"/><circle cx="70" cy="70" r="8"/></g>',
  ],
  ['#8dbbff', '#3a72c4', '<path d="M62 22v38a11 11 0 1 1-6-10V34l-20 5v28a11 11 0 1 1-6-10V30z" fill="#10222b"/>'],
];
const share = (dir: 'ltr' | 'rtl', line: string, small: string) => `
  <style>${faces}
    * { margin: 0; box-sizing: border-box }
    body { width: 1200px; height: 630px; background: #ff7350; color: #10222b; font-family: V; overflow: hidden;
           display: grid; grid-template-columns: 1fr 420px; align-items: center; padding: 0 72px; direction: ${dir} }
    .name { font: 400 44px L; display: flex; align-items: center; gap: 16px; direction: ltr; justify-content: ${dir === 'rtl' ? 'flex-end' : 'flex-start'} }
    h1 { font: 400 ${dir === 'rtl' ? 100 : 90}px/1.1 L; margin: 34px 0 26px }
    p { font-size: 34px; font-weight: 600; line-height: 1.5 }
    .pieces { display: grid; grid-template-columns: 1fr 1fr; gap: 26px }
    .pieces svg { width: 100%; border-radius: 34px }
  </style>
  <div><div class="name"><svg width="68" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#fff"/>${mark}</svg>Wanger Party</div>
  <h1>${line}</h1><p>${small}</p></div>
  <div class="pieces">${pieces.map(([c, d, art]) => `<svg viewBox="0 0 100 108"><rect width="100" height="108" rx="18" fill="${d}"/><rect width="100" height="100" rx="18" fill="${c}"/>${art}</svg>`).join('')}</div>`;
/** `inset` leaves the margin that phones cut off when they round the icon. */
const icon = (inset: number) => `<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>
  <svg viewBox="${-inset} ${-inset} ${64 + 2 * inset} ${64 + 2 * inset}"><rect x="-32" y="-32" width="128" height="128" fill="#ff7350"/>${mark}</svg>`;

const jobs: [string, number, number, string][] = [
  [
    'share-en.png',
    1200,
    630,
    share('ltr', 'Come and play', 'Party games on everyone’s own phone. No app, no account.'),
  ],
  [
    'share-fa.png',
    1200,
    630,
    share('rtl', 'بیایید بازی کنیم', 'بازی گروهی، هر کس با گوشی خودش.<br>بدون نصب و بدون حساب.'),
  ],
  ['apple-touch-icon.png', 180, 180, icon(4)],
  ['icon-192.png', 192, 192, icon(4)],
  ['icon-512.png', 512, 512, icon(4)],
  ['icon-maskable.png', 512, 512, icon(14)],
];
const browser = await chromium.launch();
for (const [name, width, height, html] of jobs) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: web(`public/${name}`) });
  await page.close();
}
await browser.close();
