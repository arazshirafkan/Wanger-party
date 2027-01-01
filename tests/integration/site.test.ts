import { createServer, type Server } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inArray } from 'drizzle-orm';
import { schema } from '@wanger/database';
import { Player, TestServer } from './server.ts';

let s: TestServer;
let hook: Server;
const received: { message: string; where: string; source: string }[] = [];
beforeAll(async () => {
  hook = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += String(d)));
    req.on('end', () => {
      received.push(JSON.parse(body));
      res.end();
    });
  }).listen(0, '127.0.0.1');
  await new Promise((done) => hook.once('listening', done));
  const dist = mkdtempSync(join(tmpdir(), 'wanger-web-'));
  writeFileSync(join(dist, 'index.html'), '<head><!-- share:start --><title>x</title><!-- share:end --></head>');
  s = await TestServer.start({
    WEB_DIST: dist,
    ERROR_WEBHOOK_URL: `http://127.0.0.1:${(hook.address() as AddressInfo).port}/`,
  });
});
afterAll(async () => {
  await s.stop();
  hook.close();
});
const html = async (url: string) => (await s.app.inject({ url })).body;

describe('link previews', () => {
  it('invite in the language of the link', async () => {
    const fa = await html('/room/ABC234?l=fa');
    expect(fa).toContain('اتاق ABC234');
    expect(fa).toContain('content="http://party.test/share-fa.png"');
    expect(fa).toContain('noindex');
    expect(await html('/room/ABC234')).toContain('Room ABC234');
    expect(await html('/games/mafia')).toMatch(/<title>[^<]*Mafia/);
    expect(await html('/')).not.toContain('share:start');
  });
  it('do not reveal whether a room exists', async () => {
    const host = await s.guest();
    const { code } = await host.ok('POST', '/api/rooms', {});
    const strip = (page: string, c: string) => page.replaceAll(c, '');
    expect(strip(await html(`/room/${code}`), code as string)).toBe(strip(await html('/room/ZZZZZ2'), 'ZZZZZ2'));
  });
  it('survive hostile addresses', async () => {
    for (const url of ['/room/%22%3E%3Cscript%3E', '/games/%3Cb%3E?l="><script>', '//evil.example/x', '//', '/room/$&'])
      expect(await html(url), url).not.toMatch(/<script>|<b>|share:start/);
  });
});

describe('error reports', () => {
  it('pass on browser crashes without personal details, once', async () => {
    const c = s.client();
    const body = { message: 'boom for someone@example.com at /x?token=abc', stack: 'at x', where: '/room' };
    expect((await c.request('POST', '/api/client-errors', body)).status).toBe(204);
    expect((await c.request('POST', '/api/client-errors', body)).status).toBe(204);
    await expect.poll(() => received.length).toBe(1);
    expect(received[0]).toMatchObject({ source: 'browser', where: '/room' });
    expect(JSON.stringify(received)).not.toMatch(/someone@|token=abc/);
    expect((await c.request('POST', '/api/client-errors', { ...body, where: 'https://x' })).code).toBe('VALIDATION');
  });
});

describe('statistics', () => {
  it('count who came back, without naming anyone', async () => {
    const [admin, a, b] = await Promise.all([s.account('Admin', 'admin'), s.account('Anna'), s.account('Ben')]);
    const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
    const joined = new Date(Date.now() - 9 * 86_400_000);
    await s.db
      .update(schema.users)
      .set({ createdAt: joined })
      .where(inArray(schema.users.id, [a.id, b.id]));
    await s.db.insert(schema.userActivity).values([
      { userId: a.id, day: day(9) },
      { userId: a.id, day: day(2) },
      { userId: b.id, day: day(9) },
    ]);
    const o = await admin.ok('GET', '/api/admin/overview');
    expect(o.cohorts.find((c: { day: number }) => c.day === 7)).toEqual({ day: 7, eligible: 2, returned: 1 });
    expect(o.activity.find((x: { day: string }) => x.day === day(9)).people).toBe(2);
    expect(JSON.stringify(o)).not.toMatch(/Anna|Ben/);
  });
  it('keep the vibration setting with the account', async () => {
    const a = await s.account('Anna');
    await a.ok('PATCH', '/api/me/preferences', { vibration: false });
    expect((await a.ok('GET', '/api/me')).user.preferences.vibration).toBe(false);
  });
});

it('a room carries the age chosen for the party night', async () => {
  const host = await s.guest();
  const { code } = await host.ok('POST', '/api/rooms', { audienceAge: 13 });
  expect((await Player.connect(host, code as string)).room.audienceAge).toBe(13);
});
