import type { Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { connect, schema } from '@wanger/database';
import { urlFor } from '../integration/global-setup.ts';
import { api, button, command, expect, result, start, test } from './helpers.ts';

let n = 0;
async function account(page: Page, name: string, role?: 'admin') {
  const email = `${name.toLowerCase()}${Date.now()}${n++}@example.com`;
  const { id } = await api<{ id: string }>(page, 'POST', '/api/auth/register', {
    displayName: name,
    email,
    password: 'a long enough password',
    acceptedTerms: true,
  });
  if (!role) return;
  const { db, pool } = connect(urlFor(`wanger_e2e_${process.env.E2E_PORT ?? '4100'}`), { max: 1 });
  await db.update(schema.users).set({ role }).where(eq(schema.users.id, id));
  await pool.end();
}

test('friends: request by code, accept, invite into a room', async ({ device }) => {
  const [ada, bo] = [await device(), await device()];
  await Promise.all([account(ada, 'Ada'), account(bo, 'Bo')]);
  await bo.goto('/profile');
  const { friendCode } = await api<{ friendCode: string }>(bo, 'GET', '/api/me').then((r) =>
    'user' in r ? (r as unknown as { user: { friendCode: string } }).user : r,
  );
  await ada.goto('/friends');
  await ada.getByLabel('Friend code').fill(friendCode);
  await button(ada, 'Add friend').click();
  await expect(ada.getByText('Request sent')).toBeVisible();
  await bo.goto('/friends');
  await button(bo, 'Accept Ada').click();
  await expect(button(bo, 'Remove Ada')).toBeVisible();

  const { code } = await api<{ code: string }>(ada, 'POST', '/api/rooms', { gameId: 'memory-cards' });
  await ada.goto(`/room/${code}`);
  await button(ada, 'Invite a friend').click();
  await ada.getByRole('dialog').getByRole('button', { name: 'Invite' }).click();
  await expect(ada.getByText('Invitation sent')).toBeVisible();
  await bo.goto('/invitations');
  await expect(bo.getByText('Ada invites you: Memory Cards')).toBeVisible();
  await button(bo, 'Join').click();
  await expect(bo.getByTestId('room-code')).toHaveText(code);
});

test('groups: create, join by code, leaderboard', async ({ device }) => {
  const [ada, bo] = [await device(), await device()];
  await Promise.all([account(ada, 'Ada'), account(bo, 'Bo')]);
  await ada.goto('/friends');
  await ada.getByLabel('Group name').fill('Friday crew');
  await button(ada, 'Create a group').click();
  await expect(ada.getByRole('heading', { name: 'Friday crew' })).toBeVisible();
  const code = (await ada.locator('#main bdi, #main [dir=ltr]').first().innerText()).trim();
  await bo.goto('/friends');
  await bo.getByLabel('Group code').fill(code);
  await button(bo, 'Join a group').click();
  await expect(bo.getByRole('heading', { name: 'Friday crew' })).toBeVisible();
  await expect(bo.getByRole('table')).toContainText('Ada');
});

test('tournament: enter, start, play the match in its room, champion appears', async ({ device }) => {
  const [ada, bo] = [await device(), await device()];
  await Promise.all([account(ada, 'Ada'), account(bo, 'Bo')]);
  await ada.goto('/tournaments');
  await ada.getByLabel('Tournament name').fill('Office cup');
  await ada.getByLabel('Game', { exact: true }).selectOption({ label: 'Rock Paper Scissors' });
  await button(ada, 'Create a tournament').click();
  await expect(ada).toHaveURL(/\/tournaments\/[A-Z0-9]{8}$/);
  const url = ada.url();
  await button(ada, 'Enter').click();
  await bo.goto(url);
  await button(bo, 'Enter').click();
  await expect(bo.getByText('2 of', { exact: false })).toBeVisible();
  await ada.reload();
  await button(ada, 'Close entries and start').click();
  await button(ada, 'Go to match').click();
  await expect(ada).toHaveURL(/\/room\//);
  await bo.reload();
  await button(bo, 'Go to match').click();
  await expect(bo.getByTestId('room-code')).toBeVisible();
  const code = ada.url().split('/').pop()!;
  const [host, other] = (await button(ada, 'Start game').isVisible()) ? [ada, bo] : [bo, ada];
  await command(host, code, { type: 'configure', config: { bestOf: '1' } });
  await button(other, 'I am ready').click();
  await start([host, other]);
  await button(ada, 'Paper').click();
  await button(bo, 'Rock').click();
  await expect(result(bo)).toHaveText('Ada wins');
  await bo.goto(url);
  await expect(bo.getByText('Ada wins the tournament')).toBeVisible();
});

test('administration: every section opens and a question pack can be written', async ({ device }) => {
  const page = await device();
  await account(page, 'Root', 'admin');
  await page.goto('/admin');
  for (const name of [
    'Overview',
    'Reports',
    'Users',
    'Live rooms',
    'Games',
    'Categories',
    'Questions',
    'Features',
    'Audit log',
  ]) {
    await page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByText('This did not load')).toBeHidden();
  }
  await page.goto('/admin/questions');
  await button(page, 'Add a pack').click();
  await page.getByRole('dialog').getByLabel('Name').fill('Office trivia');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Office trivia' }).click();
  await page.getByLabel('Text', { exact: true }).fill('Which floor has the best coffee?');
  await page.getByLabel('Topic').fill('office');
  await page.getByLabel('Accepted answers').fill('Third\n3');
  await page.getByLabel('Options or clues').fill('Third\nFirst\nSecond\nFourth');
  await button(page, 'Add question').click();
  await expect(page.getByText('Which floor has the best coffee?')).toBeVisible();
  await page.goto('/admin/audit');
  await expect(page.getByRole('table')).toContainText('pack');
});
