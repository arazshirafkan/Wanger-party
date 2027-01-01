import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@wanger/database';
import { Player, startGame, table, TestServer, type Client } from './server.ts';

let s: TestServer;
beforeAll(async () => void (s = await TestServer.start()));
afterAll(() => s.stop());

const trivia = (i: number) => ({ text: `Own question ${i}?`, answers: [`right ${i}`], options: ['a', 'b', 'c'] });
async function pack(owner: Client, kind = 'trivia', items: object[] = []) {
  const { id } = await owner.ok('POST', '/api/packs', { name: 'Ours', kind, locale: 'en' });
  if (items.length) await owner.ok('POST', `/api/packs/${id}/items`, { items });
  return id as string;
}

describe('personal question packs', () => {
  it('belong to one account and appear nowhere else', async () => {
    const [owner, other, admin] = await Promise.all([
      s.account('Owner'),
      s.account('Other'),
      s.account('Admin', 'admin'),
    ]);
    const id = await pack(owner, 'trivia', [trivia(1), trivia(2)]);
    expect((await owner.ok('GET', '/api/packs')).items).toEqual([
      { id, name: 'Ours', kind: 'trivia', locale: 'en', items: 2 },
    ]);
    expect((await owner.ok('GET', `/api/packs/${id}`)).items.map((i: { text: string }) => i.text).sort()).toEqual([
      'Own question 1?',
      'Own question 2?',
    ]);
    for (const [method, url, body] of [
      ['GET', `/api/packs/${id}`],
      ['PATCH', `/api/packs/${id}`, { name: 'Mine now' }],
      ['POST', `/api/packs/${id}/items`, { items: [trivia(3)] }],
      ['DELETE', `/api/packs/${id}`],
    ] as const)
      expect((await other.request(method, url, body)).status, `${method} ${url}`).toBe(404);
    expect((await (await s.guest()).request('GET', '/api/packs')).code).toBe('ACCOUNT_REQUIRED');
    expect(JSON.stringify(await admin.ok('GET', '/api/admin/packs'))).not.toContain(id);
    expect((await admin.request('GET', `/api/admin/packs/${id}/questions`)).status).toBe(404);
    await owner.ok('DELETE', `/api/packs/${id}`);
    expect((await owner.ok('GET', '/api/packs')).items).toEqual([]);
  });
  it('checks the shape, the words and the size of what is added', async () => {
    const owner = await s.account('Owner');
    const add = async (kind: string, item: object) =>
      (await owner.request('POST', `/api/packs/${await pack(owner, kind)}/items`, { items: [item] })).code;
    expect(await add('trivia', { text: 'Q?', answers: [], options: ['a', 'b', 'c'] })).toBe('VALIDATION');
    expect(await add('trivia', { text: 'Q?', answers: ['a'], options: ['A', 'b', 'c'] })).toBe('VALIDATION');
    expect(await add('dilemma', { text: 'x', options: ['tea'] })).toBe('VALIDATION');
    expect(await add('dilemma', { text: 'x', options: ['tea', 'coffee'] })).toBeUndefined();
    expect(await add('character', { text: 'Grandma', options: ['Knits'] })).toBeUndefined();
    expect(await add('act', { text: 'fuck' })).toBe('TEXT_BLOCKED');
    const id = await pack(owner, 'act');
    const batch = (n: number) => ({ items: Array.from({ length: n }, (_, i) => ({ text: `Thing ${i}` })) });
    await owner.ok('POST', `/api/packs/${id}/items`, batch(100));
    expect((await owner.request('POST', `/api/packs/${id}/items`, batch(101))).code).toBe('VALIDATION');
    // Two at once must not slip past the limit together.
    const both = await Promise.all([1, 2].map(() => owner.request('POST', `/api/packs/${id}/items`, batch(60))));
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });
  it('come first in the host’s room, survive a restart and leave with the host', async () => {
    const own = await TestServer.start();
    const owner = await own.account('Owner');
    const id = await pack(owner, 'trivia', [1, 2, 3].map(trivia));
    const { code } = await owner.ok('POST', '/api/rooms', { gameId: 'general-knowledge' });
    const guest = await (await own.account('Guest')).play(code);
    const url = `/api/rooms/${code}/packs`;
    expect((await guest.client.request('PUT', url, { packs: [] })).code).toBe('HOST_ONLY');
    const foreign = await pack(guest.client);
    expect((await owner.request('PUT', url, { packs: [foreign] })).status).toBe(404);
    await owner.ok('PUT', url, { packs: [id] });
    await guest.until(() => guest.room.packs.length === 1);
    await own.restart();

    const host = await Player.connect(owner, code);
    const back = await Player.connect(guest.client, code);
    expect(host.room.packs).toEqual([id]);
    await host.cmd({ type: 'configure', config: { rounds: 3 } });
    await back.cmd({ type: 'ready', ready: true });
    await startGame([host, back]);
    await host.until(() => host.game?.phase === 'question');
    expect(host.view().question.text).toMatch(/^Own question/);
    await host.cmd({ type: 'end' });
    await host.cmd({ type: 'transfer-host', playerId: back.seat });
    await host.until(() => host.room.packs.length === 0);
    await own.stop();
  });
});

describe('what a room has already seen', () => {
  const rounds = 5;
  it('does not come back in the next game, and the youngest player decides what fits', async () => {
    const [host, guest] = (await table(s, 'general-knowledge', 1, { rounds })) as [Player, Player];
    const used = async () => {
      const [row] = await s.db.select().from(schema.rooms).where(eq(schema.rooms.code, host.room.code));
      return row!.usedContent;
    };
    const play = async () => {
      await guest.cmd({ type: 'ready', ready: true });
      await startGame([host, guest]);
      await host.cmd({ type: 'end' });
      await host.until(() => host.game?.status !== 'IN_PROGRESS');
      await host.cmd({ type: 'lobby' });
      await host.until(() => host.game === null);
    };
    await play();
    await expect.poll(async () => (await used()).length).toBe(rounds);
    await play();
    await expect.poll(async () => (await used()).length).toBe(rounds * 2);
    expect(new Set(await used()).size).toBe(rounds * 2);

    expect(host.room.audienceAge).toBe(10);
    expect(await guest.cmd({ type: 'settings', audienceAge: 18 })).toBe('HOST_ONLY');
    expect(await host.cmd({ type: 'settings', audienceAge: 6 })).toBeNull();
    await guest.until(() => guest.room.audienceAge === 6);
  });
});
