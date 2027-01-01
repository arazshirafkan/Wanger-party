import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameSnapshot, ServerMessage } from '@wanger/shared';
import { applyEvent, RoomConnection } from '../lib/room.ts';
import { deviceName } from '../pages/account.tsx';
import { safeNext } from '../pages/auth.tsx';
import { nextSeat } from '../room/play.tsx';
import { pathOf } from '../games/sketch-guess.tsx';

describe('passing one device around', () => {
  const mine = ['a', 'b', 'c'];
  it('stays while the current seat still has something to do', () => {
    expect(nextSeat('b', mine, ['a', 'b'])).toBe('b');
  });
  it('moves to the next waiting seat, wrapping around', () => {
    expect(nextSeat('a', mine, ['c', 'x'])).toBe('c');
    expect(nextSeat('c', mine, ['b'])).toBe('b');
  });
  it('stays when only other devices are waited for', () => {
    expect(nextSeat('a', mine, ['x'])).toBe('a');
  });
});

describe('small helpers', () => {
  it('only follows internal links after signing in', () => {
    expect(safeNext('/room/ABC234')).toBe('/room/ABC234');
    for (const bad of [null, 'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)'])
      expect(safeNext(bad).startsWith('/') && !/^\/[/\\]/.test(safeNext(bad))).toBe(true);
  });
  it('names devices briefly', () => {
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit/605 Version/18.0 Safari/604')).toBe(
      'Safari, iPhone',
    );
    expect(deviceName('')).toBeNull();
  });
  it('draws a dot for a single tap and scales to the 4:3 canvas', () => {
    expect(pathOf([10, 1000])).toBe('M10 750h0.1');
    expect(pathOf([0, 0, 500, 500])).toBe('M0 0L500 375');
  });
});

describe('sketch events', () => {
  const game = { views: { a: { strokes: [], guesses: [] } } } as unknown as GameSnapshot;
  const stroke = (id: string, points: number[]) => ({
    kind: 'stroke' as const,
    stroke: { id, color: 0, size: 6, points },
  });
  const strokes = (g: GameSnapshot) => (g.views.a as { strokes: { id: string; points: number[] }[] }).strokes;
  it('extend the last line, start new ones, undo and clear', () => {
    let g = applyEvent(game, stroke('1', [0, 0]));
    g = applyEvent(g, stroke('1', [5, 5]));
    g = applyEvent(g, stroke('2', [9, 9]));
    expect(strokes(g).map((s) => s.points)).toEqual([
      [0, 0, 5, 5],
      [9, 9],
    ]);
    expect(strokes(applyEvent(g, { kind: 'undo' }))).toHaveLength(1);
    expect(strokes(applyEvent(g, { kind: 'clear' }))).toEqual([]);
    expect(strokes(game)).toEqual([]);
  });
});

class FakeSocket {
  static OPEN = 1;
  static CONNECTING = 0;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: { t: string; id?: string }[] = [];
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: () => void;
  constructor() {
    FakeSocket.all.push(this);
  }
  send(d: string) {
    this.sent.push(JSON.parse(d));
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  says(m: ServerMessage) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
}
describe('room connection', () => {
  let conn: RoomConnection;
  const socket = () => FakeSocket.all.at(-1)!;
  const sent = () =>
    socket()
      .sent.filter((m) => m.t !== 'ping')
      .at(-1)!;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeSocket);
    FakeSocket.all = [];
    conn = new RoomConnection('ws://x');
    socket().open();
  });
  afterEach(() => {
    conn.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it('resolves accepted commands and rejects refused ones with the server’s code', async () => {
    const ok = conn.cmd({ type: 'start' });
    socket().says({ t: 'ok', id: sent().id! });
    await expect(ok).resolves.toBeUndefined();
    const bad = conn.cmd({ type: 'start' });
    socket().says({ t: 'err', id: sent().id!, code: 'HOST_ONLY' });
    await expect(bad).rejects.toMatchObject({ code: 'HOST_ONLY' });
  });
  it('reports a lost connection and keeps trying with growing delays', async () => {
    const lost = expect(conn.cmd({ type: 'start' })).rejects.toMatchObject({ code: 'OFFLINE' });
    socket().close();
    await lost;
    expect(conn.store.getState().status).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(600);
    expect(FakeSocket.all).toHaveLength(2);
    socket().close();
    await vi.advanceTimersByTimeAsync(300);
    expect(FakeSocket.all).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(FakeSocket.all).toHaveLength(3);
    socket().open();
    expect(conn.store.getState().status).toBe('open');
  });
  it('does not come back after being removed', async () => {
    socket().says({ t: 'closed', reason: 'kicked' });
    socket().close();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(conn.store.getState().closedReason).toBe('kicked');
  });
});
