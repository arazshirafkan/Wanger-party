import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Player, table, TestServer } from './server.ts';

let s: TestServer;
beforeAll(async () => void (s = await TestServer.start()));
afterAll(() => s.stop());

describe('room lifecycle', () => {
  it('creates, joins, readies, transfers and leaves', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1)) as [Player, Player];
    await host.until(() => host.room.status === 'READY');
    expect(host.room.code).toMatch(/^[2-9A-HJKMNP-TV-Z]{6}$/);
    expect(host.room.seats.map((x) => [x.isHost, x.connected])).toEqual([
      [true, true],
      [false, true],
    ]);
    expect(JSON.stringify(guest.messages)).not.toContain((await host.client.ok('GET', '/api/me')).user.id);

    expect(await guest.cmd({ type: 'start' })).toBe('HOST_ONLY');
    expect(await guest.cmd({ type: 'configure', config: {} })).toBe('HOST_ONLY');
    expect(await guest.cmd({ type: 'kick', playerId: host.seat })).toBe('HOST_ONLY');
    expect(await host.cmd({ type: 'configure', config: { bestOf: '99' } })).toBe('VALIDATION');

    expect(await host.cmd({ type: 'transfer-host', playerId: guest.seat })).toBeNull();
    expect(await host.cmd({ type: 'start' })).toBe('HOST_ONLY');
    await guest.cmd({ type: 'leave' });
    await host.until(() => host.room.seats.length === 1 && host.room.seats[0]!.isHost);
  });
  it('removes a kicked player and keeps them out', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1)) as [Player, Player];
    await host.cmd({ type: 'kick', playerId: guest.seat });
    await guest.until(() => guest.closed);
    expect(guest.messages.at(-1)).toEqual({ t: 'closed', reason: 'kicked' });
    expect((await guest.client.request('POST', `/api/rooms/${host.room.code}/join`)).code).toBe('KICKED');
    await expect(Player.connect(guest.client, host.room.code)).rejects.toThrow('403');
  });
  it('enforces locks and capacity', async () => {
    const [host] = (await table(s, 'rock-paper-scissors', 0)) as [Player];
    await host.cmd({ type: 'settings', locked: true });
    expect((await (await s.guest()).request('POST', `/api/rooms/${host.room.code}/join`)).code).toBe('ROOM_LOCKED');
    await host.cmd({ type: 'settings', locked: false, capacity: 2 });
    await (await s.guest()).join(host.room.code);
    expect((await (await s.guest()).request('POST', `/api/rooms/${host.room.code}/join`)).code).toBe('ROOM_FULL');
  });
  it('lists only open public rooms and shows no player details', async () => {
    const [host] = (await table(s, 'rock-paper-scissors', 0)) as [Player];
    const list = async () =>
      (await s.client().ok('GET', '/api/rooms/public')).items.filter(
        (r: { code: string }) => r.code === host.room.code,
      );
    expect(await list()).toEqual([]);
    await host.cmd({ type: 'settings', visibility: 'public', name: 'Open table' });
    const [card] = await list();
    expect(Object.keys(card).sort()).toEqual([
      'capacity',
      'code',
      'gameId',
      'locale',
      'locked',
      'name',
      'players',
      'playing',
    ]);
  });
  it('makes guessing codes impractical', async () => {
    // Its own server: the lockout is per address and would affect the other tests.
    const own = await TestServer.start();
    const c = await own.guest();
    const seen: string[] = [];
    for (let i = 0; i < 14; i++) seen.push((await c.request('GET', `/api/rooms/ZZZZZ${'23456789ABCDEF'[i]}`)).code!);
    expect(seen.slice(0, 12).every((x) => x === 'ROOM_NOT_FOUND')).toBe(true);
    expect(seen.at(-1)).toBe('RATE_LIMITED');
    await own.stop();
  });
  it('needs balanced teams for team games', async () => {
    const [host, a] = (await table(s, 'charades', 3)) as [Player, Player, Player, Player];
    for (const seat of host.room.seats) await host.cmd({ type: 'set-team', playerId: seat.id, team: 0 });
    expect(await host.cmd({ type: 'start' })).toBe('TEAMS_UNBALANCED');
    expect(await a.cmd({ type: 'set-team', playerId: host.seat, team: 1 })).toBe('FORBIDDEN');
    await host.cmd({ type: 'shuffle-teams', count: 2 });
    expect(await host.cmd({ type: 'start' })).toBeNull();
    await host.until(() => host.game?.teamScores !== null);
  });
});
