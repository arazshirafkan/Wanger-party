import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Player, startGame, table, TestServer } from './server.ts';

let s: TestServer;
beforeAll(async () => void (s = await TestServer.start()));
afterAll(() => s.stop());

describe('socket access', () => {
  it('needs a session, a known origin and membership', async () => {
    const [host] = (await table(s, 'mafia', 0)) as [Player];
    const { code } = host.room;
    await expect(Player.connect(s.client(), code)).rejects.toThrow('401');
    const outsider = await s.guest();
    await expect(Player.connect(outsider, code)).rejects.toThrow('403');
    await expect(Player.connect(outsider, 'ZZZZZZ')).rejects.toThrow('403');
    await expect(Player.connect(host.client, code, { origin: 'https://evil.example' })).rejects.toThrow('403');
  });
  it('survives malformed, oversized and hostile messages', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1)) as [Player, Player];
    for (const bad of [
      '',
      '{',
      '[]',
      'null',
      '{"t":"act"}',
      '{"t":"cmd","id":"1","cmd":{"type":"__proto__"}}',
      '{"t":"cmd","id":"2","cmd":{"type":"settings","name":{"$gt":""}}}',
    ])
      guest.raw(bad);
    await guest.until(() => guest.messages.filter((m) => m.t === 'err').length === 7);
    expect(guest.messages.filter((m) => m.t === 'err').every((m) => m.t === 'err' && m.code === 'INVALID_ACTION')).toBe(
      true,
    );
    guest.raw(JSON.stringify({ t: 'cmd', id: 'x', cmd: { type: 'settings', name: 'a'.repeat(20_000) } }));
    await guest.until(() => guest.closed);
    expect(guest.closed!.code).toBe(1009);
    expect(await host.cmd({ type: 'ready', ready: true })).toBeNull();
  });
  it('disconnects a flooding client without affecting the room', async () => {
    const strict = await TestServer.start({ RATE_LIMIT_SCALE: '1' });
    const [host, guest] = (await table(strict, 'rock-paper-scissors', 1)) as [Player, Player];
    for (let i = 0; i < 400; i++) guest.raw({ t: 'ping', at: i });
    await guest.until(() => guest.closed);
    expect(guest.closed!.code).toBe(1008);
    expect(await host.cmd({ type: 'ready', ready: true })).toBeNull();
    await strict.stop();
  });
});

describe('cheating', () => {
  it('cannot act for others, replay, skip ahead or invent points', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1, { bestOf: '1' })) as [Player, Player];
    await startGame([host, guest]);
    const throwRock = { type: 'throw', hand: 'rock' };
    expect(await guest.act(throwRock, { as: host.seat })).toBe('NOT_A_SEAT');
    expect(await guest.act({ type: 'throw', hand: 'rock', points: 999, scores: { [guest.seat]: 999 } })).toBeNull();
    const id = randomUUID();
    expect(await host.act(throwRock, { id, step: 999 })).toBe('STALE_ACTION');
    expect(await guest.act({ type: 'set-score', value: 5 })).toBe('INVALID_ACTION');
    expect(await guest.act(throwRock)).toBe('ALREADY_SUBMITTED');
    expect(host.game!.scores).toEqual({ [host.seat]: 0, [guest.seat]: 0 });
  });
  it('applies exactly one of many simultaneous submissions', async () => {
    const [host, guest] = (await table(s, 'rock-paper-scissors', 1)) as [Player, Player];
    await startGame([host, guest]);
    const { step } = guest.game!;
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        guest.act({ type: 'throw', hand: ['rock', 'paper', 'scissors'][i % 3] }, { step }),
      ),
    );
    expect(results.filter((r) => r === null)).toHaveLength(1);
    expect(guest.view().mine).toBe('rock');
  });
});

describe('hidden information on the wire', () => {
  it('never sends other players’ mafia roles to any device', async () => {
    const players = await table(s, 'mafia', 6, { mafiaCount: '2' });
    await startGame(players);
    for (const p of players) await p.act({ type: 'ack' });
    await Promise.all(players.map((p) => p.until(() => p.game?.phase === 'night')));
    const role = (p: Player) => p.view().role as string;
    const mafia = players.filter((p) => role(p) === 'mafia');
    expect(mafia).toHaveLength(2);
    const target = players.find((p) => role(p) === 'citizen')!;
    await mafia[0]!.act({ type: 'night', target: target.seat });
    for (const p of players) {
      // Everything this device has ever received.
      for (const m of p.messages) {
        if (m.t !== 'game' || !m.game) continue;
        expect(Object.keys(m.game.views).every((seat) => p.room.mySeats.includes(seat))).toBe(true);
        for (const v of Object.values(m.game.views) as Record<string, unknown>[]) {
          expect(v.roles).toBeNull();
          if (v.role !== 'mafia') expect([v.partners, v.partnerChoices]).toEqual([[], {}]);
        }
      }
      if (role(p) !== 'mafia') {
        // Nothing may say whom the mafia picked.
        expect(JSON.stringify(p.view())).not.toMatch(/"mafia"/);
        expect(p.view()).toMatchObject({ partners: [], partnerChoices: {}, myNight: null });
      }
    }
  });
  it('never sends quiz answers or the drawing word early', async () => {
    const [host, guest] = (await table(s, 'sketch-guess', 1)) as [Player, Player];
    await startGame([host, guest]);
    const artist = host.view().isDrawer ? host : guest;
    const other = artist === host ? guest : host;
    const word = artist.view().options[0] as string;
    await artist.act({ type: 'pick', index: 0 });
    await artist.act({ type: 'stroke', id: 'a', color: 1, size: 5, points: [1, 1, 50, 50] });
    await other.until(() => other.messages.some((m) => m.t === 'event' && m.event.kind === 'stroke'));
    expect(JSON.stringify(other.messages)).not.toContain(JSON.stringify(word));
    // A spectator who joins mid-game gets no private view at all.
    const late = await (await s.guest('Late')).play(host.room.code);
    await late.until(() => late.game);
    expect(late.game!.views).toEqual({});
  });
});

describe('administration', () => {
  it('is invisible to ordinary users and guests', async () => {
    const user = await s.account();
    const paths = ['overview', 'users', 'reports', 'rooms', 'catalog', 'packs', 'flags', 'audit'];
    for (const p of paths) {
      expect((await s.client().request('GET', `/api/admin/${p}`)).status).toBe(401);
      expect((await user.request('GET', `/api/admin/${p}`)).status).toBe(404);
    }
    expect((await user.request('PUT', `/api/admin/users/${user.id}/role`, { role: 'admin' })).status).toBe(404);
    // Mass assignment does not work either.
    await user.ok('PATCH', '/api/me/profile', { bio: 'hi', role: 'admin' });
    expect((await user.ok('GET', '/api/me')).user.role).toBe('user');
  });
  it('limits moderators to moderation', async () => {
    const mod = await s.account('Mod', 'moderator');
    const admin = await s.account('Admin', 'admin');
    const user = await s.account('Troll');
    await mod.ok('GET', '/api/admin/reports');
    expect((await mod.request('GET', '/api/admin/audit')).status).toBe(404);
    expect((await mod.request('PATCH', '/api/admin/games/mafia', { status: 'archived' })).status).toBe(404);
    expect(
      (await mod.request('POST', `/api/admin/users/${admin.id}/moderate`, { action: 'suspend', reason: 'coup' }))
        .status,
    ).toBe(403);
    const found = (await mod.ok('GET', '/api/admin/users?q=Troll')).items.find((u: { id: string }) => u.id === user.id);
    expect(found.email).not.toBe(user.email);

    const room = await s.app.services.rooms.create(
      { id: user.id, displayName: 'Troll', avatar: 'fox' },
      { name: '', visibility: 'private', capacity: 4, locale: 'en' },
    );
    const online = await Player.connect(user, room.code);
    await mod.ok('POST', `/api/admin/users/${user.id}/moderate`, {
      action: 'suspend',
      days: 3,
      reason: 'Abusive language',
    });
    await online.until(() => online.closed);
    expect((await user.ok('GET', '/api/me')).user).toBeNull();
    expect(
      (await user.request('POST', '/api/auth/login', { email: user.email, password: 'correct horse battery' })).code,
    ).toBe('ACCOUNT_SUSPENDED');
    const log = await admin.ok('GET', '/api/admin/audit?q=user.suspend');
    expect(log.items[0]).toMatchObject({ actor: 'Mod', target: user.id });
  });
  it('publishes content only through review, and only games that exist', async () => {
    const admin = await s.account('Editor', 'admin');
    await admin.ok('POST', '/api/admin/games', {
      id: 'four-in-a-row',
      categoryId: 'strategy-board',
      name: { en: 'Four', fa: 'چهار' },
    });
    expect((await admin.request('PATCH', '/api/admin/games/four-in-a-row', { status: 'published' })).code).toBe(
      'CONFLICT',
    );
    await admin.ok('PATCH', '/api/admin/games/four-in-a-row', { status: 'review' });
    expect((await admin.request('PATCH', '/api/admin/games/four-in-a-row', { status: 'published' })).code).toBe(
      'GAME_UNAVAILABLE',
    );

    await admin.ok('PATCH', '/api/admin/games/who-am-i', { status: 'archived' });
    const ids = async () => (await s.client().ok('GET', '/api/catalog')).games.map((g: { id: string }) => g.id);
    expect(await ids()).not.toContain('who-am-i');
    expect((await (await s.guest()).request('POST', '/api/rooms', { gameId: 'who-am-i' })).code).toBe(
      'GAME_UNAVAILABLE',
    );
    for (const status of ['draft', 'review', 'published'])
      await admin.ok('PATCH', '/api/admin/games/who-am-i', { status });
    expect(await ids()).toContain('who-am-i');

    const pack = await admin.ok('POST', '/api/admin/packs', { kind: 'dilemma', locale: 'en', name: 'Extra' });
    expect(
      (
        await admin.request('POST', `/api/admin/packs/${pack.id}/questions`, {
          category: 'general',
          difficulty: 1,
          text: 'x',
        })
      ).json.error.params.field,
    ).toBe('options');
    const before = (await admin.ok('GET', '/api/admin/packs')).items.find((p: { id: string }) => p.id === pack.id);
    expect(before).toMatchObject({ name: 'Extra', questions: 0 });
    await admin.ok('POST', `/api/admin/packs/${pack.id}/questions`, {
      category: 'general',
      difficulty: 1,
      text: 'Snow / Sand',
      options: ['Snow', 'Sand'],
    });
    const loaded = () =>
      JSON.stringify([
        ...((s.app.services.content as unknown as { items: Map<string, unknown> }).items.get(
          'dilemma:en',
        ) as unknown[]),
      ]).includes('Snow / Sand');
    expect(loaded()).toBe(false);
    for (const status of ['review', 'published']) await admin.ok('PATCH', `/api/admin/packs/${pack.id}`, { status });
    expect(loaded()).toBe(true);
  });
  it('turns features off for real', async () => {
    const admin = await s.account('Ops', 'admin');
    await admin.ok('PUT', '/api/admin/flags/party-night', { enabled: false });
    expect((await s.client().request('POST', '/api/party-night/plan', { players: 4, minutes: 30 })).code).toBe(
      'FEATURE_DISABLED',
    );
    await admin.ok('PUT', '/api/admin/flags/party-night', { enabled: true });
  });
});
