import { randomUUID } from 'node:crypto';
import { test as base, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import WebSocket from 'ws';
import type { RoomCommand, ServerMessage } from '@wanger/shared';

export { expect };
/** Any uncaught error, missing translation or blocked resource fails the test that caused it. */
const NOISE = /WebSocket connection to|net::ERR_INTERNET_DISCONNECTED|net::ERR_FAILED|status of 4\d\d/;
export const test = base.extend<{ problems: string[]; device: (o?: DeviceOptions) => Promise<Page> }>({
  problems: [
    // Playwright needs the destructuring pattern, even when nothing is used.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const problems: string[] = [];
      await use(problems);
      expect(problems, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
  device: async ({ browser, problems }, use) => {
    const open: BrowserContext[] = [];
    await use(async (o = {}) => {
      const page = await newDevice(browser, problems, o);
      open.push(page.context());
      return page;
    });
    await Promise.all(open.map((c) => c.close()));
  },
});
interface DeviceOptions {
  /** Signs in as a guest with this name before the first page. */
  name?: string;
  locale?: 'en-US' | 'fa-IR';
  phone?: boolean;
  dark?: boolean;
}
async function newDevice(browser: Browser, problems: string[], o: DeviceOptions): Promise<Page> {
  const context = await browser.newContext({
    locale: o.locale ?? 'en-US',
    colorScheme: o.dark ? 'dark' : 'light',
    viewport: o.phone ? { width: 390, height: 800 } : { width: 1100, height: 850 },
  });
  const page = await context.newPage();
  const who = o.name ?? 'visitor';
  page.on('pageerror', (e) => problems.push(`${who}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !NOISE.test(m.text()) && problems.push(`${who}: ${m.text()}`));
  if (o.name) await api(page, 'POST', '/api/auth/guest', { displayName: o.name });
  return page;
}

export async function api<T = Record<string, unknown>>(
  page: Page,
  method: string,
  url: string,
  data?: unknown,
): Promise<T> {
  const origin = test.info().project.use.baseURL!;
  const r = await page.request.fetch(origin + url, { method, data, headers: { 'x-requested-with': 'wanger', origin } });
  if (!r.ok()) throw new Error(`${method} ${url}: ${r.status()} ${await r.text()}`);
  return (r.status() === 204 ? {} : await r.json()) as T;
}

/** Sends one command as this browser's user over a separate socket, for setup that is tested elsewhere. */
export async function command(page: Page, code: string, cmd: RoomCommand): Promise<void> {
  const origin = test.info().project.use.baseURL!;
  const cookies = await page.context().cookies(origin);
  const ws = new WebSocket(`${origin.replace('http', 'ws')}/ws?room=${code}`, {
    headers: { origin, cookie: cookies.map((c) => `${c.name}=${c.value}`).join('; ') },
  });
  const id = randomUUID();
  await new Promise<void>((resolve, reject) => {
    ws.on('error', reject);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'cmd', id, cmd })));
    ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ServerMessage;
      if (m.t === 'ok' && m.id === id) resolve();
      if (m.t === 'err' && m.id === id) reject(new Error(`${cmd.type}: ${m.code}`));
    });
  }).finally(() => ws.close());
}

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });

/** Opens one browser per player in a room with the game chosen and everyone ready. */
export async function table(
  device: (o?: DeviceOptions) => Promise<Page>,
  gameId: string,
  names: string[],
  config: Record<string, unknown> = {},
): Promise<{ code: string; pages: Page[] }> {
  const pages = await Promise.all(names.map((name) => device({ name })));
  const host = pages[0]!;
  const { code } = await api<{ code: string }>(host, 'POST', '/api/rooms', { gameId });
  await command(host, code, { type: 'configure', config });
  await host.goto(`/room/${code}`);
  for (const p of pages.slice(1)) {
    await p.goto(`/room/${code}`);
    await button(p, 'Join this room').click();
    await button(p, 'I am ready').click();
  }
  await expect(host.getByTestId('seat')).toHaveCount(names.length);
  return { code, pages };
}
export async function start(pages: Page[]): Promise<void> {
  await button(pages[0]!, 'Start game').click();
  await Promise.all(pages.map((p) => expect(p.getByText('Get ready', { exact: true })).toBeVisible()));
  await Promise.all(pages.map((p) => expect(p.getByText('Get ready', { exact: true })).toBeHidden()));
}
export const result = (page: Page) => page.getByTestId('result-title');
