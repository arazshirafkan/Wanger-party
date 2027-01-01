import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@wanger/database';
import { Player, startGame, table, TestServer } from './server.ts';

let s: TestServer;
beforeAll(async () => void (s = await TestServer.start()));
afterAll(() => s.stop());

const rows = <T>(q: PromiseLike<T[]>) => expect.poll(async () => (await q).length);

describe('a full game', () => {
  it('plays, saves the result, awards achievements and offers a rematch', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1, { bestOf: '1' })) as [Player, Player];
    await startGame([host, guest]);
    const sessionId = host.game!.sessionId;
    // Both submit at the same moment.
    expect(
      await Promise.all([host.act({ type: 'throw', hand: 'rock' }), guest.act({ type: 'throw', hand: 'scissors' })]),
    ).toEqual([null, null]);
    await guest.until(() => guest.game?.status === 'COMPLETED');
    expect(guest.game!.result).toMatchObject({ winners: [host.seat], cooperative: false });

    await rows(s.db.select().from(schema.gameResults).where(eq(schema.gameResults.sessionId, sessionId))).toBe(1);
    const scores = await s.db.select().from(schema.playerScores).where(eq(schema.playerScores.sessionId, sessionId));
    expect(scores.map((x) => [x.name, x.score, x.rank, x.won]).sort()).toEqual([
      ['Guest 1', 0, 2, false],
      ['Host', 1, 1, true],
    ]);
    // Private state does not outlive the game.
    expect(
      await s.db.select().from(schema.gameStateSnapshots).where(eq(schema.gameStateSnapshots.sessionId, sessionId)),
    ).toEqual([]);
    expect(await s.db.select().from(schema.gameRounds).where(eq(schema.gameRounds.sessionId, sessionId))).toHaveLength(
      1,
    );
    const actions = await s.db.select().from(schema.gameActions).where(eq(schema.gameActions.sessionId, sessionId));
    expect(actions.map((a) => a.type)).toEqual(['throw', 'throw']);

    const history = await host.client.ok('GET', '/api/me/history');
    expect(history.items[0]).toMatchObject({ sessionId, gameId: 'rock-paper-scissors', won: true, players: 2 });
    expect((await host.client.ok('GET', `/api/me/history/${sessionId}`)).players).toHaveLength(2);
    expect((await (await s.guest()).request('GET', `/api/me/history/${sessionId}`)).status).toBe(404);
    const earned = (await host.client.ok('GET', '/api/me/achievements')).items.filter(
      (a: { earnedAt: string | null }) => a.earnedAt,
    );
    expect(earned.map((a: { id: string }) => a.id)).toEqual(['first-game', 'first-win']);

    expect(await host.cmd({ type: 'rematch' })).toBeNull();
    await guest.until(() => guest.game !== null && guest.game.sessionId !== sessionId);
    expect(guest.game!.status).toBe('STARTING');
  });
  it('supports several seats on one device, mixed with remote players', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1, { bestOf: '1' })) as [Player, Player];
    await host.cmd({ type: 'add-seat', name: 'Grandma', avatar: 'owl' });
    await host.until(() => host.room.mySeats.length === 2);
    await startGame([host, guest]);
    const grandma = host.room.mySeats[1]!;
    expect(Object.keys(host.game!.views)).toHaveLength(2);
    expect(Object.keys(guest.game!.views)).toEqual([guest.seat]);
    expect(await host.act({ type: 'throw', hand: 'rock' })).toBeNull();
    expect(await guest.act({ type: 'throw', hand: 'paper' }, { as: grandma })).toBe('NOT_A_SEAT');
    expect(await host.act({ type: 'throw', hand: 'paper' }, { as: grandma })).toBeNull();
    expect(await guest.act({ type: 'throw', hand: 'rock' })).toBeNull();
    await host.until(() => host.game?.status === 'COMPLETED');
    expect(host.game!.result!.winners).toEqual([grandma]);
  });
});
