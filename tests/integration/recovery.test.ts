import { describe, expect, it } from 'vitest';
import { Player, startGame, table, TestServer } from './server.ts';

describe('recovery', () => {
  it('resumes a game after the server restarts', async () => {
    const own = await TestServer.start();
    const [host, guest] = (await table(own, 'mafia', 3)) as [Player, Player, Player, Player];
    await startGame([host, guest]);
    const role = host.view().role;
    await host.act({ type: 'ack' });
    const { sessionId, step } = host.game!;
    await own.restart();
    const back = await Player.connect(host.client, host.room.code);
    await back.until(() => back.game?.status === 'IN_PROGRESS');
    expect(back.game).toMatchObject({ sessionId, step });
    expect(back.view().role).toBe(role);
    expect(back.game!.pending).not.toContain(back.seat);
    expect(back.game!.deadline! - Date.now()).toBeGreaterThan(40_000);
    await own.stop();
  });
});
