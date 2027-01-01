import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Player, startGame, table, TestServer } from './server.ts';

let s: TestServer;
beforeAll(async () => void (s = await TestServer.start()));
afterAll(() => s.stop());

describe('party night', () => {
  it('plans, plays through and keeps a shared leaderboard', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1)) as [Player, Player];
    const plan = await host.client.ok('POST', '/api/party-night/plan', { players: 2, minutes: 30 });
    expect(plan.games.length).toBeGreaterThan(0);
    await host.cmd({
      type: 'party-start',
      games: [
        { gameId: 'rock-paper-scissors', minutes: 1 },
        { gameId: 'memory-cards', minutes: 5 },
      ],
    });
    expect(await host.cmd({ type: 'select-game', gameId: 'mafia' })).toBe('FORBIDDEN');
    await guest.cmd({ type: 'ready', ready: true });
    await startGame([host, guest]);
    for (let i = 0; i < 3; i++) {
      await host.until(() => host.game?.phase === 'choosing' && host.game.round === i + 1);
      await Promise.all([host.act({ type: 'throw', hand: 'rock' }), guest.act({ type: 'throw', hand: 'scissors' })]);
      await host.cmd({ type: 'skip' });
    }
    await host.until(() => host.room.party?.recap.length === 1);
    expect(host.room.party!.totals).toEqual({ [host.seat]: 5, [guest.seat]: 3 });
    await host.cmd({ type: 'party-next' });
    expect(host.room.gameId).toBe('memory-cards');
    await host.cmd({ type: 'party-next' });
    await guest.until(() => guest.room.party?.finished);
  });
});
