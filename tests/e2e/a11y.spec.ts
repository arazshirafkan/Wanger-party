import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { api, button, command, expect, start, table, test } from './helpers.ts';

async function scan(page: Page, where: string) {
  // Entrance animations blend colours for a moment.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const found = violations.map(
    (v) =>
      `${v.id}: ${v.nodes
        .slice(0, 3)
        .map((n) => `${n.html.slice(0, 160)} ${n.failureSummary?.split('\n')[1] ?? ''}`)
        .join(' | ')}`,
  );
  expect.soft(found, where).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect.soft(overflow, `${where} scrolls sideways`).toBeLessThanOrEqual(0);
}
const PAGES = [
  '/',
  '/games',
  '/games/mafia',
  '/categories/card-games',
  '/party-night',
  '/help',
  '/privacy',
  '/sign-in',
  '/sign-up',
  '/guest',
  '/rooms',
  '/tournaments',
];
const MEMBER = [
  '/dashboard',
  '/library',
  '/friends',
  '/invitations',
  '/history',
  '/achievements',
  '/profile',
  '/settings',
  '/packs',
];

for (const [label, options] of [
  ['English, light, wide', {}],
  ['Persian, dark, phone', { locale: 'fa-IR', dark: true, phone: true }],
] as const)
  test(`no automatic accessibility findings on pages: ${label}`, async ({ device }) => {
    const page = await device({ ...options });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator('#main h1')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await scan(page, path);
    }
    await api(page, 'POST', '/api/auth/register', {
      displayName: 'Mina',
      email: `${Date.now()}${Math.random().toString(36).slice(2, 7)}@example.com`,
      password: 'a long enough password',
      acceptedTerms: true,
    });
    for (const path of MEMBER) {
      await page.goto(path);
      await expect(page.locator('#main h1')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await scan(page, path);
    }
  });

test('no automatic accessibility findings in rooms, games and results', async ({ device }) => {
  const { pages, code } = await table(device, 'rock-paper-scissors', ['Ada', 'Bo'], {});
  const host = pages[0]!;
  await scan(host, 'lobby');
  const tv = await device();
  await tv.goto(`/tv/${code}`);
  await expect(tv.getByTestId('room-code')).toBeVisible();
  await scan(tv, 'television');
  for (const gameId of [
    'rock-paper-scissors',
    'general-knowledge',
    'memory-cards',
    'sketch-guess',
    'mystery-mission',
    'name-place-animal-thing',
    'would-you-rather',
    'word-chain',
    'code-breaking',
    'dots-and-boxes',
    'haft-khabis',
    'chain-story',
  ]) {
    await command(host, code, { type: 'select-game', gameId });
    await command(pages[1]!, code, { type: 'ready', ready: true });
    await start(pages);
    await expect(host.locator('#main').getByRole('heading').nth(0)).toBeVisible();
    await scan(host, gameId);
    await scan(tv, `${gameId} on a television`);
    await command(host, code, { type: 'end' });
    await expect(host.getByTestId('result-title')).toBeVisible();
    if (gameId === 'rock-paper-scissors') await scan(host, 'results');
    await command(host, code, { type: 'lobby' });
    await expect(host.getByTestId('room-code')).toBeVisible();
  }
});

test('keyboard only: skip link, create a room and use a dialog', async ({ device }) => {
  const page = await device({ name: 'Ada' });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await button(page, 'Create a room').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/room\//);
  await button(page, 'Choose a game').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(button(page, 'Choose a game')).toBeFocused();
});
