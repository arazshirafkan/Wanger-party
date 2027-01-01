import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Player, startGame, table, TestServer, type Client } from './server.ts';

let s: TestServer;
beforeAll(async () => void (s = await TestServer.start()));
afterAll(() => s.stop());
const code = async (c: Client) => (await c.ok('GET', '/api/me')).user.friendCode as string;
const befriend = async (a: Client, b: Client) => {
  await a.ok('POST', '/api/friends', { code: await code(b) });
  await b.ok('POST', `/api/friends/${a.id}/accept`);
};

describe('friends', () => {
  it('needs consent from both sides', async () => {
    const [a, b] = [await s.account('Ana'), await s.account('Ben')];
    await a.ok('POST', '/api/friends', { code: await code(b) });
    expect((await a.request('POST', `/api/friends/${b.id}/accept`)).status).toBe(404);
    expect((await b.ok('GET', '/api/friends')).incoming).toMatchObject([{ id: a.id, name: 'Ana' }]);
    await b.ok('POST', `/api/friends/${a.id}/accept`);
    expect((await a.ok('GET', '/api/friends')).friends).toMatchObject([{ id: b.id }]);
  });
  it('respects blocks, preferences and guests', async () => {
    const [a, b] = [await s.account(), await s.account()];
    await befriend(a, b);
    await b.ok('POST', '/api/blocks', { userId: a.id });
    expect((await a.ok('GET', '/api/friends')).friends).toEqual([]);
    expect((await a.request('POST', '/api/friends', { code: await code(b) })).status).toBe(404);
    const private_ = await s.account();
    await private_.ok('PATCH', '/api/me/preferences', { allowFriendRequests: false });
    expect((await a.request('POST', '/api/friends', { code: await code(private_) })).status).toBe(404);
    expect((await (await s.guest()).request('GET', '/api/friends')).code).toBe('ACCOUNT_REQUIRED');
  });
  it('keeps a blocked person out of your room without saying why', async () => {
    const [host, troll] = [await s.account(), await s.account()];
    await host.ok('POST', '/api/blocks', { userId: troll.id });
    const room = await host.ok('POST', '/api/rooms', {});
    expect((await troll.request('POST', `/api/rooms/${room.code}/join`)).code).toBe('ROOM_NOT_FOUND');
  });
  it('lets friends, and only friends, invite each other', async () => {
    const [a, b, stranger] = [await s.account('Ana'), await s.account(), await s.account()];
    await befriend(a, b);
    const room = await a.ok('POST', '/api/rooms', {});
    expect((await a.request('POST', `/api/rooms/${room.code}/invitations`, { userId: stranger.id })).code).toBe(
      'FORBIDDEN',
    );
    await a.ok('POST', `/api/rooms/${room.code}/invitations`, { userId: b.id });
    expect((await b.ok('GET', '/api/invitations')).items).toMatchObject([{ code: room.code, from: 'Ana' }]);
    await b.join(room.code);
    expect((await b.ok('GET', '/api/invitations')).items).toEqual([]);
  });
});

describe('groups', () => {
  it('ranks members by games they played together', async () => {
    const [a, b] = [await s.account('Ana'), await s.account('Ben')];
    const { id } = await a.ok('POST', '/api/groups', { name: 'Family', kind: 'family' });
    expect((await b.request('GET', `/api/groups/${id}`)).status).toBe(404);
    await b.ok('POST', '/api/groups/join', { code: (await a.ok('GET', `/api/groups/${id}`)).joinCode });
    const room = await a.ok('POST', '/api/rooms', { gameId: 'rock-paper-scissors' });
    const pa = await Player.connect(a, room.code);
    const pb = await b.play(room.code);
    await pa.cmd({ type: 'configure', config: { bestOf: '1' } });
    await pb.cmd({ type: 'ready', ready: true });
    await startGame([pa, pb]);
    await Promise.all([pa.act({ type: 'throw', hand: 'paper' }), pb.act({ type: 'throw', hand: 'rock' })]);
    await pa.cmd({ type: 'skip' });
    await expect
      .poll(async () =>
        (await b.ok('GET', `/api/groups/${id}`)).members.map((m: { name: string; played: number; won: number }) => [
          m.name,
          m.played,
          m.won,
        ]),
      )
      .toEqual([
        ['Ana', 1, 1],
        ['Ben', 1, 0],
      ]);
    expect((await a.ok('GET', '/api/recent-players')).items).toMatchObject([{ name: 'Ben' }]);
    expect((await b.request('DELETE', `/api/groups/${id}/members/${a.id}`)).code).toBe('FORBIDDEN');
  });
});

describe('reports', () => {
  it('reaches moderators with the right person attached', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1)) as [Player, Player];
    await guest.client.ok('POST', '/api/reports', {
      roomCode: host.room.code,
      seatId: host.seat,
      reason: 'harassment',
      details: 'Rude name',
    });
    const outsider = await s.guest();
    expect((await outsider.request('POST', '/api/reports', { roomCode: host.room.code, reason: 'spam' })).code).toBe(
      'NOT_IN_ROOM',
    );
    const mod = await s.account('Mod', 'moderator');
    const { items } = await mod.ok('GET', '/api/admin/reports?status=open');
    expect(items[0]).toMatchObject({ reason: 'harassment', targetName: 'Host', roomCode: host.room.code });
    await mod.ok('PATCH', `/api/admin/reports/${items[0].id}`, { status: 'resolved' });
  });
});

describe('tournaments', () => {
  it('runs a bracket through real games to a champion', async () => {
    const owner = await s.account('Owner');
    const { code: cup } = await owner.ok('POST', '/api/tournaments', {
      name: 'Cup',
      gameId: 'rock-paper-scissors',
      format: 'single-elimination',
      maxEntrants: 4,
    });
    const people = [owner, await s.account('P2'), await s.account('P3')];
    for (const p of people) await p.ok('POST', `/api/tournaments/${cup}/join`, {});
    expect((await owner.request('POST', `/api/tournaments/${cup}/join`, {})).code).toBe('ALREADY_SUBMITTED');
    expect((await people[1]!.request('POST', `/api/tournaments/${cup}/start`)).code).toBe('FORBIDDEN');
    await owner.ok('POST', `/api/tournaments/${cup}/start`);
    const get = (c = owner) => c.ok('GET', `/api/tournaments/${cup}`);

    for (let round = 0; round < 2; round++) {
      const t = await get();
      const m = t.matches.find((x: { playable: boolean }) => x.playable);
      const mine = await Promise.all(people.map(async (p) => ({ p, id: (await get(p)).mine as string })));
      const [x, y] = m.slots.map((slot: { entrant: string }) => mine.find((z) => z.id === slot.entrant)!.p) as [
        Client,
        Client,
      ];
      const third = mine.find((z) => z.p !== x && z.p !== y)!.p;
      const room = await x.ok('POST', `/api/tournaments/${cup}/matches/${m.id}/room`);
      expect((await y.ok('POST', `/api/tournaments/${cup}/matches/${m.id}/room`)).code).toBe(room.code);
      expect((await third.request('POST', `/api/rooms/${room.code}/join`)).code).toBe('FORBIDDEN');
      const px = await Player.connect(x, room.code);
      const py = await y.play(room.code);
      await px.cmd({ type: 'configure', config: { bestOf: '1' } });
      await py.cmd({ type: 'ready', ready: true });
      await startGame([px, py]);
      await Promise.all([px.act({ type: 'throw', hand: 'rock' }), py.act({ type: 'throw', hand: 'scissors' })]);
      await px.cmd({ type: 'skip' });
      await expect
        .poll(async () => (await get()).matches.find((z: { id: string }) => z.id === m.id).score)
        .toEqual([1, 0]);
    }
    const done = await get();
    expect(done.status).toBe('finished');
    expect(done.standings[0].rank).toBe(1);
  }, 30_000);
  it('refuses games that do not fit the format', async () => {
    const owner = await s.account();
    for (const [gameId, entrant] of [
      ['mafia', 'individual'],
      ['mystery-mission', 'individual'],
      ['general-knowledge', 'team'],
    ]) {
      expect(
        (await owner.request('POST', '/api/tournaments', { name: 'Nope', gameId, entrant, format: 'round-robin' }))
          .code,
      ).toBe('GAME_UNAVAILABLE');
    }
  });
});
