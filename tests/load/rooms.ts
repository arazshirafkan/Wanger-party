/**
 * Fills a server with rooms of four that play at a human pace, and reports what players would feel.
 *
 *   pnpm build && pnpm test:load            steps of 50, 150 and 300 rooms, about a minute
 *   ROOMS=100,500 SECONDS=30 pnpm test:load
 *
 * The clients run in this process and the server in another, on the same machine. Real capacity
 * also depends on the network and the host, so read the numbers as a baseline, not a promise.
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpus } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import type { GameSnapshot, RoomSnapshot, ServerMessage } from '@wanger/shared';

const PORT = process.env.LOAD_PORT ?? '4200';
const ORIGIN = `http://localhost:${PORT}`;
const STEPS = (process.env.ROOMS ?? '50,150,300').split(',').map(Number);
const SECONDS = Number(process.env.SECONDS ?? 12);
const SEATS = 4;
const LIMIT_P95_MS = 250;

const samples: number[] = [];
const errors = new Map<string, number>();
const fail = (what: string) => errors.set(what, (errors.get(what) ?? 0) + 1);
let received = 0;
let measuring = false;
let finished = 0;

const call = async (method: string, url: string, cookie: string, body?: unknown) => {
  const r = await fetch(ORIGIN + url, {
    method,
    headers: {
      origin: ORIGIN,
      'x-requested-with': 'wanger',
      ...(body !== undefined && { 'content-type': 'application/json' }),
      ...(cookie && { cookie }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${await r.text()}`);
  return r;
};

class Player {
  private ws!: WebSocket;
  private sent = new Map<string, number>();
  private room?: RoomSnapshot;
  private actedOn = '';
  closing = false;
  constructor(
    readonly cookie: string,
    readonly host: boolean,
  ) {}
  static async create(name: string, host: boolean) {
    const r = await call('POST', '/api/auth/guest', '', { displayName: name });
    return new Player(
      r.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .join('; '),
      host,
    );
  }
  async connect(code: string) {
    this.ws = new WebSocket(`ws://localhost:${PORT}/ws?room=${code}`, {
      headers: { origin: ORIGIN, cookie: this.cookie },
    });
    this.ws.on('message', (d) => this.receive(JSON.parse(String(d)) as ServerMessage));
    this.ws.on('close', () => !this.closing && fail('socket closed'));
    await new Promise((ok, no) => this.ws.once('open', ok).once('error', no));
  }
  send(body: object) {
    const id = randomUUID();
    this.sent.set(id, performance.now());
    this.ws.send(JSON.stringify({ ...body, id }));
  }
  private receive(m: ServerMessage) {
    received++;
    if (m.t === 'room') this.room = m.room;
    if (m.t === 'ok' || (m.t === 'err' && m.id)) {
      const at = this.sent.get(m.id!);
      this.sent.delete(m.id!);
      if (at !== undefined && measuring) samples.push(performance.now() - at);
    }
    // A throw that arrives as the round ends is refused by design, exactly as for a slow person.
    if (m.t === 'err' && m.code !== 'STALE_ACTION' && m.code !== 'WRONG_PHASE') fail(`refused: ${m.code}`);
    if (m.t === 'game' && m.game) this.play(m.game);
  }
  private play(g: GameSnapshot) {
    const me = this.room?.mySeats[0];
    if (!me) return;
    const moment = `${g.sessionId}/${g.step}`;
    if (this.actedOn === moment) return;
    if (g.result) {
      this.actedOn = moment;
      if (this.host) {
        finished++;
        setTimeout(() => !this.closing && this.send({ t: 'cmd', cmd: { type: 'rematch' } }), 500);
      }
    } else if (g.pending.includes(me)) {
      this.actedOn = moment;
      const hand = ['rock', 'paper', 'scissors'][Math.floor(Math.random() * 3)];
      setTimeout(
        () => !this.closing && this.send({ t: 'act', as: me, step: g.step, action: { type: 'throw', hand } }),
        300 + Math.random() * 2000,
      );
    }
  }
  close() {
    this.closing = true;
    this.ws.close();
  }
}

const everyone: Player[] = [];
async function openRoom(n: number) {
  const players = await Promise.all(Array.from({ length: SEATS }, (_, i) => Player.create(`P${n} ${i}`, i === 0)));
  const host = players[0]!;
  const created = await call('POST', '/api/rooms', host.cookie, { gameId: 'rock-paper-scissors' });
  const { code } = (await created.json()) as { code: string };
  await Promise.all(players.slice(1).map((p) => call('POST', `/api/rooms/${code}/join`, p.cookie, {})));
  await Promise.all(players.map((p) => p.connect(code)));
  for (const p of players.slice(1)) p.send({ t: 'cmd', cmd: { type: 'ready', ready: true } });
  await sleep(300);
  host.send({ t: 'cmd', cmd: { type: 'start' } });
  everyone.push(...players);
}
const at = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;

const server = spawn(process.execPath, ['--import', 'tsx', 'tests/e2e/server.ts'], {
  env: { ...process.env, E2E_PORT: PORT },
  stdio: ['ignore', 'inherit', 'inherit'],
});
const serverStats = async () => {
  const { execFileSync } = await import('node:child_process');
  const [rss, time] = execFileSync('ps', ['-o', 'rss=,cputimes=', '-p', String(server.pid)])
    .toString()
    .trim()
    .split(/\s+/)
    .map(Number);
  return { mb: rss! / 1024, cpu: time! };
};
let ok = true;
try {
  for (let i = 0; ; i++) {
    if (
      await fetch(`${ORIGIN}/healthz`).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    if (i > 100) throw new Error('The server did not start.');
    await sleep(200);
  }
  console.log(`${cpus().length} × ${cpus()[0]!.model}, Node ${process.version}, ${SECONDS} s per step`);
  const rows = [];
  let rooms = 0;
  for (const target of STEPS) {
    const began = performance.now();
    while (rooms < target) {
      const batch = Math.min(10, target - rooms);
      await Promise.all(Array.from({ length: batch }, (_, i) => openRoom(rooms + i)));
      rooms += batch;
    }
    const opening = (performance.now() - began) / 1000;
    await sleep(4000); // Past the countdown.
    samples.length = received = 0;
    const before = await serverStats();
    measuring = true;
    await sleep(SECONDS * 1000);
    measuring = false;
    const after = await serverStats();
    const s = samples.toSorted((a, b) => a - b);
    rows.push({
      rooms,
      players: rooms * SEATS,
      'opened in s': +opening.toFixed(1),
      'actions/s': Math.round(s.length / SECONDS),
      'messages out/s': Math.round(received / SECONDS),
      'p50 ms': +at(s, 0.5).toFixed(1),
      'p95 ms': +at(s, 0.95).toFixed(1),
      'p99 ms': +at(s, 0.99).toFixed(1),
      'server CPU %': Math.round(((after.cpu - before.cpu) / SECONDS) * 100),
      'server MB': Math.round(after.mb),
    });
    if (at(s, 0.95) > LIMIT_P95_MS || !s.length) ok = false;
  }
  console.table(rows);
  console.log(`Games finished: ${finished}. Problems: ${errors.size ? JSON.stringify([...errors]) : 'none'}.`);
  if (errors.size) ok = false;
} finally {
  for (const p of everyone) p.close();
  server.kill('SIGTERM');
}
console.log(ok ? 'PASS' : `FAIL (limit: p95 ${LIMIT_P95_MS} ms and no problems)`);
process.exit(ok ? 0 : 1);
