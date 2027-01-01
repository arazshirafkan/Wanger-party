import type { WebSocketRoute } from '@playwright/test';
import { api, button, command, expect, result, start, table, test } from './helpers.ts';

test('a visitor plays from the home page to a rematch with a friend who got the link', async ({ device }) => {
  const host = await device();
  await host.goto('/');
  await button(host, 'Create a room').click();
  await host.getByLabel('Name', { exact: true }).fill('Ada');
  await host.getByRole('dialog').getByRole('button', { name: 'Create a room' }).click();
  await expect(host).toHaveURL(/\/room\/[A-Z0-9]{6}$/);
  const code = (await host.getByTestId('room-code').innerText()).trim();
  await button(host, 'Choose a game').click();
  await host
    .getByRole('dialog')
    .getByRole('button', { name: /^Rock Paper Scissors/ })
    .click();
  await expect(host.getByRole('heading', { name: 'Rock Paper Scissors' })).toBeVisible();
  await host.getByRole('radio', { name: '1', exact: true }).check({ force: true });

  const guest = await device({ phone: true });
  await guest.goto(`/room/${code}`);
  await expect(guest.getByText('1 of 12')).toBeVisible();
  await guest.getByLabel('Name', { exact: true }).fill('Bo');
  await button(guest, 'Join this room').click();
  await expect(host.getByText('1 player is not ready')).toBeVisible();
  await expect(button(host, 'Start game')).toBeDisabled();
  await button(guest, 'I am ready').click();
  await start([host, guest]);

  await button(host, 'Rock').click();
  await button(guest, 'Scissors').click();
  await expect(result(host)).toHaveText('Ada wins');
  await expect(result(guest)).toHaveText('Ada wins');
  await button(host, 'Play again').click();
  await expect(guest.getByText('Get ready', { exact: true })).toBeVisible();
  // Results outlive the room.
  await guest.goto('/history');
  await guest.getByRole('link', { name: /Rock Paper Scissors/ }).click();
  await expect(guest.getByText('Ada')).toBeVisible();
});

test('registration, sign-out, sign-in and a guest’s results moving along', async ({ device }) => {
  const page = await device();
  const email = `${Date.now()}@example.com`;
  await page.goto('/sign-up');
  await button(page, 'Create account').click();
  await expect(page.getByText('Use at least 10 characters.')).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('Mina');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a long enough password');
  await page.getByRole('checkbox').check();
  await button(page, 'Create account').click();
  await expect(button(page, 'Account menu for Mina')).toBeVisible();
  await button(page, 'Account menu for Mina').click();
  await button(page, 'Sign out').click();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('not the password');
  await button(page, 'Sign in').click();
  await expect(page.getByText('The email or password is wrong.')).toBeVisible();
  await page.getByLabel('Password').fill('a long enough password');
  await button(page, 'Sign in').click();
  await expect(button(page, 'Account menu for Mina')).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Nothing on this page' })).toBeVisible();
});

test('a player who drops out mid-game returns to the same moment', async ({ device }) => {
  const { pages } = await table(device, 'general-knowledge', ['Ada', 'Bo'], { rounds: 3, seconds: 60 });
  const [host, guest] = pages as [(typeof pages)[0], (typeof pages)[0]];
  await start(pages);
  const question = await guest.locator('#main h2').first().innerText();
  await guest.context().setOffline(true);
  await guest.evaluate(() => window.dispatchEvent(new Event('offline')));
  await guest.close({ runBeforeUnload: false });
  await expect(host.getByText('Time left')).toBeHidden();
  const back = await guest.context().newPage();
  await guest.context().setOffline(false);
  await back.goto(host.url());
  await expect(back.locator('#main h2').first()).toHaveText(question);
  await back.locator('#main button[aria-pressed=false]:enabled').first().click();
  await host.locator('#main button[aria-pressed=false]:enabled').first().click();
  await expect(back.getByText(/^The answer is/)).toBeVisible();
});

test('the page recovers by itself when the connection returns', async ({ device }) => {
  const { pages, code } = await table(device, 'rock-paper-scissors', ['Ada', 'Bo'], { bestOf: '9' });
  const [host, guest] = pages as [(typeof pages)[0], (typeof pages)[0]];
  // A proxy in front of the socket stands in for a network that comes and goes.
  let down = false;
  const sockets: WebSocketRoute[] = [];
  await guest.routeWebSocket(/\/ws\?/, (ws) => {
    if (down) return void ws.close();
    ws.connectToServer();
    sockets.push(ws);
  });
  await guest.reload();
  await expect(guest.getByTestId('room-code')).toBeVisible();
  down = true;
  for (const ws of sockets) await ws.close();
  await expect(guest.getByText('Reconnecting. The game is still there.')).toBeVisible();
  await expect(host.getByText('Disconnected')).toBeVisible();
  await command(host, code, { type: 'select-game', gameId: 'memory-cards' });
  down = false;
  await expect(guest.getByRole('heading', { name: 'Memory Cards' })).toBeVisible({ timeout: 15_000 });
  await expect(guest.getByText('Reconnecting. The game is still there.')).toBeHidden();
});

test('one device: private screens stay covered until the right person confirms', async ({ device }) => {
  const page = await device({ name: 'Ada', phone: true });
  const { code } = await api<{ code: string }>(page, 'POST', '/api/rooms', { gameId: 'mafia' });
  await page.goto(`/room/${code}`);
  for (const name of ['Bo', 'Cyrus', 'Dina']) {
    await button(page, 'Add a player on this device').click();
    await page.getByRole('dialog').getByLabel('Name', { exact: true }).fill(name);
    await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByTestId('seat').filter({ hasText: name })).toBeVisible();
  }
  await start([page]);
  const roles: string[] = [];
  for (const name of ['Ada', 'Bo', 'Cyrus', 'Dina']) {
    await expect(page.getByRole('heading', { name: `Pass the device to ${name}` })).toBeVisible();
    await expect(page.getByTestId('role')).toHaveCount(0);
    await button(page, `I am ${name}`).click();
    await expect(page.getByTestId('role')).toHaveCount(0);
    await button(page, 'Show my role').click();
    roles.push((await page.getByTestId('role').getAttribute('data-role'))!);
    await button(page, 'I know my role').click();
  }
  expect(roles.filter((r) => r === 'mafia')).toHaveLength(1);
  await expect(page.getByRole('heading', { name: /^Pass the device/ })).toBeVisible();
});

test('Persian: direction, digits, switching language and a whole game', async ({ device }) => {
  const page = await device({ locale: 'fa-IR', name: 'سارا', phone: true });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('همه دعوت‌اند');
  await expect(page.getByText('۲ تا ۱۲ نفر').first()).toBeVisible();
  await button(page, 'English').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Everyone is invited');
  await button(page, 'فارسی').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

  await button(page, 'ساختن اتاق').click();
  await expect(page).toHaveURL(/\/room\//);
  const code = page.url().split('/').pop()!;
  await command(page, code, { type: 'select-game', gameId: 'general-knowledge' });
  await command(page, code, { type: 'configure', config: { rounds: 3 } });
  await button(page, 'شروع بازی').click();
  for (let round = 0; round < 3; round++) {
    await page.locator('#main button[aria-pressed=false]:enabled').first().click({ timeout: 15_000 });
    await expect(page.getByText(/^جواب:/)).toBeVisible();
    await button(page, 'بعدی').click();
  }
  await expect(result(page)).toBeVisible();
});

test('host controls: pause, resume, remove a player, end early', async ({ device }) => {
  const { pages } = await table(device, 'word-chain', ['Ada', 'Bo', 'Cyrus'], { seconds: 60 });
  const [host, , third] = pages as [(typeof pages)[0], (typeof pages)[0], (typeof pages)[0]];
  await button(host, 'Options for Cyrus').click();
  await button(host, 'Remove from room').click();
  await expect(third.getByRole('heading', { name: 'The host removed you' })).toBeVisible();
  await start(pages.slice(0, 2));
  await button(host, 'Pause').click();
  await expect(pages[1]!.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await button(host, 'Resume').first().click();
  await expect(pages[1]!.getByRole('heading', { name: 'Paused' })).toBeHidden();
  await button(host, 'Host options').click();
  await button(host, 'End game').click();
  await host.getByRole('dialog').getByRole('button', { name: 'End game' }).click();
  await expect(result(pages[1]!)).toHaveText('Game ended');
});

test('party night: a plan becomes a room with the first game ready', async ({ device }) => {
  const page = await device({ name: 'Ada' });
  await page.goto('/party-night');
  await button(page, /^Mix a plan$/).click();
  await button(page, 'Start this party').click();
  await expect(page).toHaveURL(/\/room\//);
  await expect(page.getByRole('heading', { name: /^Party night: game 1 of/ })).toBeVisible();
});

test('a broken or closed link explains itself', async ({ device }) => {
  const page = await device();
  await page.goto('/room/ZZZZZZ');
  await expect(page.getByRole('heading', { name: 'This room is not open' })).toBeVisible();
  await page.goto('/nowhere');
  await expect(page.getByRole('heading', { name: 'Nothing on this page' })).toBeVisible();
});
