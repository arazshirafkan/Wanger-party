import type { Page } from '@playwright/test';
import { api, button, expect, start, table, test } from './helpers.ts';

const member = (page: Page, displayName: string) =>
  api(page, 'POST', '/api/auth/register', {
    displayName,
    email: `${Date.now()}${Math.random().toString(36).slice(2, 7)}@example.com`,
    password: 'a long enough password',
    acceptedTerms: true,
  });

test('inviting: a QR code, a link in the room’s language, and a television by code', async ({ device }) => {
  const host = await device({ name: 'Ada' });
  const { code } = await api<{ code: string }>(host, 'POST', '/api/rooms', { gameId: 'mafia', locale: 'fa' });
  await host.goto(`/room/${code}`);
  await host.getByRole('button', { name: 'Invite' }).click();
  const dialog = host.getByRole('dialog');
  await expect(dialog.getByRole('img', { name: 'QR code that opens this room' })).toBeVisible();
  const link = (await dialog.getByText(/\/room\//).innerText()).trim();
  expect(link).toMatch(new RegExp(`/room/${code}\\?l=fa$`));

  // Someone who has never been here gets the site in the language of the invitation.
  const friend = await device({ phone: true });
  await friend.goto(link);
  await expect(friend.locator('html')).toHaveAttribute('lang', 'fa');

  const tv = await device();
  await tv.goto('/tv');
  await tv.getByLabel('Room code').fill('nope');
  await button(tv, 'Show room').click();
  await expect(tv.getByText('ZZZZZ2')).toBeHidden();
  await tv.getByLabel('Room code').fill('ZZZZZ2');
  await button(tv, 'Show room').click();
  await expect(tv.getByText('There is no open room with that code.')).toBeVisible();
  await tv.getByLabel('Room code').fill(code.toLowerCase());
  await button(tv, 'Show room').click();
  await expect(tv.getByTestId('room-code')).toHaveText(code);
  await expect(tv.getByText('Ada')).toBeVisible();
  await expect(host.getByText('1 screen', { exact: true })).toBeVisible();

  await dialog.getByRole('button', { name: 'Close' }).click();
  await button(host, 'Party').click();
  await expect(tv.getByTestId('reactions').getByText('🎉').first()).toBeAttached();
  await button(host, 'Room settings').click();
  await button(host, 'Disconnect the shared screen').click();
  await expect(tv.getByText('The room has closed or the host disconnected this screen.')).toBeVisible();
});

test('a player can be reported in the middle of a game', async ({ device }) => {
  const { pages } = await table(device, 'rock-paper-scissors', ['Ada', 'Bo']);
  await start(pages);
  const guest = pages[1]!;
  await button(guest, 'Scores').click();
  await button(guest, 'Report player').click();
  await guest.getByRole('dialog').getByRole('button', { name: 'Ada' }).click();
  await guest.getByLabel('What happened?').selectOption('cheating');
  await button(guest, 'Send report').click();
  await expect(guest.getByText('Report sent to the moderators')).toBeVisible();
  await expect(button(guest, 'Rock')).toBeVisible();
});

test('own questions: written once, used in a room', async ({ device }) => {
  const host = await device();
  await member(host, 'Mina');
  await host.goto('/packs');
  await host.getByLabel('Pack name').fill('Family night');
  await host.getByLabel('For which game?').selectOption('dilemma');
  await button(host, 'Create pack').click();
  await expect(host.getByRole('heading', { name: 'Family night' })).toBeVisible();
  for (const [a, b] of [
    ['Grandma’s soup', 'Dad’s rice'],
    ['Tea', 'Coffee'],
    ['Sea', 'Mountain'],
  ] as const) {
    await host.getByLabel('First option').fill(a);
    await host.getByLabel('Second option').fill(b);
    await button(host, 'Add').click();
    await expect(host.getByText(`${a} / ${b}`)).toBeVisible();
  }
  const { code } = await api<{ code: string }>(host, 'POST', '/api/rooms', { gameId: 'would-you-rather' });
  await host.goto(`/room/${code}`);
  await button(host, 'Room settings').click();
  await host.getByRole('switch', { name: /Family night/ }).click();
  await expect(host.getByRole('switch', { name: /Family night/ })).toBeChecked();
  await host.keyboard.press('Escape');
  const guest = await device({ name: 'Bo' });
  await guest.goto(`/room/${code}`);
  await button(guest, 'Join this room').click();
  await button(guest, 'I am ready').click();
  await start([host, guest]);
  await expect(guest.locator('#main').getByRole('button', { name: /soup|rice|Tea|Coffee|Sea|Mountain/ })).toHaveCount(
    2,
  );
});

test('on a phone the games are visible before the filters', async ({ device }) => {
  const page = await device({ phone: true });
  await page.goto('/games');
  await expect(page.getByLabel('Search')).toBeVisible();
  await expect(page.getByLabel('Players', { exact: true })).toBeHidden();
  const first = await page.locator('#main article, #main li').first().boundingBox();
  expect(first!.y).toBeLessThan(700);
  await button(page, 'Filters').click();
  await page.getByLabel('Players', { exact: true }).selectOption('2');
  await expect(button(page, 'Filters (1)')).toBeVisible();
});

test('opens without a connection once it has been visited', async ({ device }) => {
  const page = await device();
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The first visit is not controlled yet, so the worker sees the pages from the second one on.
  await page.goto('/help');
  await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.context().setOffline(true);
  await page.goto('/help');
  await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible();
  await page.goto('/room/ABC234');
  await expect(page.getByRole('link', { name: /Wanger Party/ }).first()).toBeVisible();
});
