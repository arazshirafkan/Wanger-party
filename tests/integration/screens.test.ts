import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SCREEN } from '@wanger/game-engine';
import { Player, startGame, table, TestServer } from './server.ts';

let s: TestServer;
beforeAll(async () => void (s = await TestServer.start()));
afterAll(() => s.stop());

describe('shared screens', () => {
  it('watch without an account, show nothing secret and cannot act', async () => {
    const players = await table(s, 'mafia', 4);
    const host = players[0]!;
    const tv = await Player.screen(s, host.room.code);
    await host.until(() => host.room.screens === 1);
    expect(tv.room.mySeats).toEqual([]);
    await startGame(players);
    await tv.until(() => tv.game?.status === 'IN_PROGRESS');
    expect(Object.keys(tv.game!.views)).toEqual([SCREEN]);
    const view = tv.view(SCREEN);
    expect(view.role).toBeFalsy();
    expect(JSON.stringify(view)).not.toMatch(/doctor"|detective"|jester"/);
    expect(await tv.cmd({ type: 'end' })).not.toBeNull();
    expect(await tv.act({ type: 'ack' }, { as: host.seat })).not.toBeNull();
    expect(await tv.act({ type: 'ack' }, { as: SCREEN })).not.toBeNull();
    expect(host.game!.status).toBe('IN_PROGRESS');
  });
  it('are limited, respect the lock and can be disconnected', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1)) as [Player, Player];
    const code = host.room.code;
    const tv = await Player.screen(s, code);
    for (let i = 0; i < 3; i++) await Player.screen(s, code);
    // The fifth is accepted as a connection and then told to go.
    await expect(Player.screen(s, code)).rejects.toThrow();
    expect(await guest.cmd({ type: 'disconnect-screens' })).toBe('HOST_ONLY');
    await host.cmd({ type: 'disconnect-screens' });
    await tv.until(() => tv.closed);
    await host.until(() => host.room.screens === 0);
    await host.cmd({ type: 'settings', locked: true });
    await expect(Player.screen(s, code)).rejects.toThrow('403');
    await expect(Player.screen(s, 'ZZZZZ2')).rejects.toThrow('404');
  });
});

describe('reactions', () => {
  it('reach everyone between games, but not during one and not in a flood', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1)) as [Player, Player];
    const got = () => guest.messages.filter((m) => m.t === 'reaction');
    await Promise.all(Array.from({ length: 5 }, () => host.cmd({ type: 'react', reaction: 'party' })));
    await guest.until(() => got().length);
    expect(got()).toEqual([{ t: 'reaction', seat: host.seat, reaction: 'party' }]);
    expect(await host.cmd({ type: 'react', reaction: '<b>' as 'party' })).toBe('INVALID_ACTION');
    await startGame([host, guest]);
    expect(await host.cmd({ type: 'react', reaction: 'wave' })).toBe('GAME_RUNNING');
  });
});
