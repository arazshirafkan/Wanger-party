import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Player, startGame, table, TestServer } from './server.ts';

let s: TestServer;
beforeAll(async () => void (s = await TestServer.start()));
afterAll(() => s.stop());

describe('pausing and presence', () => {
  it('only the host can pause, resume, skip and end', async () => {
    const [host, guest] = (await table(s, 'would-you-rather', 1)) as [Player, Player];
    await startGame([host, guest]);
    for (const type of ['pause', 'skip', 'end'] as const) expect(await guest.cmd({ type })).toBe('HOST_ONLY');
    await host.cmd({ type: 'pause' });
    await guest.until(() => guest.game?.status === 'PAUSED');
    expect(await guest.act({ type: 'vote', option: 0 })).toBe('GAME_PAUSED');
    await host.cmd({ type: 'resume' });
    await host.cmd({ type: 'skip' });
    await guest.until(() => guest.game?.phase === 'results');
    await host.cmd({ type: 'end' });
    await guest.until(() => guest.game?.status === 'CANCELLED');
  });
  it('reconnects to the same seat with the same private view', async () => {
    const [host, guest] = (await table(s, 'truth-or-lie', 2)) as [Player, Player, Player];
    await startGame([host, guest]);
    await guest.act({ type: 'write', truths: ['I like tea', 'I have a cat'], lie: 'I can fly' });
    const { seat } = guest;
    const mine = guest.view().mine;
    guest.ws.terminate();
    await host.until(() => host.room.seats.find((x) => x.id === seat)?.connected === false);
    const back = await Player.connect(guest.client, host.room.code);
    await back.until(() => back.game);
    expect(back.seat).toBe(seat);
    expect(back.view().mine).toEqual(mine);
    await host.until(() => host.room.seats.find((x) => x.id === seat)?.connected);
  });
  it('hands the host role over when the host stays away', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1)) as [Player, Player];
    host.ws.terminate();
    await guest.until(() => guest.room.seats.some((x) => x.isHost && !x.connected));
    s.app.services.rooms.sweep(Date.now() + 10_000);
    expect(guest.room.seats.find((x) => x.isHost)!.id).not.toBe(guest.seat);
    s.app.services.rooms.sweep(Date.now() + 60_000);
    await guest.until(() => guest.room.seats.find((x) => x.isHost)?.id === guest.seat);
  });
  it('expires rooms nobody is in', async () => {
    const [host] = (await table(s, 'rock-paper-scissors', 0)) as [Player];
    const { code } = host.room;
    host.ws.terminate();
    await expect.poll(() => s.app.services.rooms.list().find((r) => r.code === code)?.connectionCount).toBe(0);
    s.app.services.rooms.sweep(Date.now() + 31 * 60_000);
    await expect
      .poll(async () =>
        (await s.guest()).request('GET', `/api/rooms/${code}`).then((r: { status: number }) => r.status),
      )
      .toBe(404);
  });
});
