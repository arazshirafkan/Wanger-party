import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { WebSocket } from 'ws';
import { connect, schema, type Db } from '@wanger/database';
import { eq } from 'drizzle-orm';
import type { GameSnapshot, Role, RoomCommand, RoomSnapshot, ServerMessage } from '@wanger/shared';
import { buildApp } from '../../apps/api/src/app.ts';
import { loadEnv } from '../../apps/api/src/config/env.ts';
import type { Mail } from '../../apps/api/src/lib/mailer.ts';
import { ADMIN_URL, TEMPLATE, urlFor } from './global-setup.ts';

export const ORIGIN = 'http://party.test';
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export class TestServer {
  app!: FastifyInstance;
  db!: Db;
  base = '';
  mails: Mail[] = [];
  private pool!: pg.Pool;
  private sockets: WebSocket[] = [];
  private constructor(
    readonly database: string,
    private extra: Record<string, string>,
  ) {}

  static async start(extra: Record<string, string> = {}): Promise<TestServer> {
    const name = `wanger_test_${randomUUID().slice(0, 8)}`;
    const admin = new pg.Client(ADMIN_URL);
    await admin.connect();
    await admin.query(`create database ${name} template ${TEMPLATE}`);
    await admin.end();
    const s = new TestServer(name, extra);
    await s.boot();
    return s;
  }
  private async boot() {
    const env = loadEnv({
      NODE_ENV: 'test',
      DATABASE_URL: urlFor(this.database),
      PUBLIC_URL: ORIGIN,
      LOG_LEVEL: 'silent',
      RATE_LIMIT_SCALE: '1000',
      COOKIE_SECRET: 'x'.repeat(32),
      ...this.extra,
    });
    ({ db: this.db, pool: this.pool } = connect(env.DATABASE_URL, { max: 5 }));
    this.app = await buildApp(env, this.db, {
      mailer: { available: true, send: async (m) => void this.mails.push(m) },
    });
    await this.app.listen({ port: 0, host: '127.0.0.1' });
    this.base = `127.0.0.1:${(this.app.server.address() as AddressInfo).port}`;
  }
  /** Stops and starts the process equivalent, keeping the database. */
  async restart() {
    await this.stop();
    await this.boot();
  }
  async stop() {
    for (const s of this.sockets.splice(0)) s.terminate();
    await this.app.close();
    await this.pool.end();
  }
  client() {
    return new Client(this);
  }
  track(s: WebSocket) {
    this.sockets.push(s);
  }
  async guest(name = 'Guest'): Promise<Client> {
    const c = this.client();
    await c.ok('POST', '/api/auth/guest', { displayName: name });
    return c;
  }
  async account(name = 'Member', role: Role = 'user'): Promise<Client> {
    const c = this.client();
    c.email = `${randomUUID().slice(0, 8)}@example.com`;
    const { id } = await c.ok('POST', '/api/auth/register', {
      displayName: name,
      email: c.email,
      password: PASSWORD,
      acceptedTerms: true,
    });
    c.id = id as string;
    if (role !== 'user') await this.db.update(schema.users).set({ role }).where(eq(schema.users.id, c.id));
    return c;
  }
}
export const PASSWORD = 'correct horse battery';

export class Client {
  cookie = '';
  email = '';
  id = '';
  constructor(readonly server: TestServer) {}
  async request(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await this.server.app.inject({
      method: method as 'GET',
      url,
      ...(body !== undefined && { payload: body as object }),
      headers: {
        'x-requested-with': 'wanger',
        origin: ORIGIN,
        ...(this.cookie && { cookie: this.cookie }),
        ...headers,
      },
    });
    for (const c of res.cookies) this.cookie = c.value ? `${c.name}=${c.value}` : '';
    const json = (res.headers['content-type'] ?? '').toString().includes('json') ? (res.json() as Json) : {};
    return {
      status: res.statusCode,
      json,
      code: (json.error as Json | undefined)?.code as string | undefined,
      headers: res.headers,
    };
  }
  async ok(method: string, url: string, body?: unknown): Promise<Json> {
    const r = await this.request(method, url, body);
    if (r.status >= 400) throw new Error(`${method} ${url} → ${r.status} ${JSON.stringify(r.json)}`);
    return r.json;
  }
  join(code: string) {
    return this.ok('POST', `/api/rooms/${code}/join`);
  }
  async play(code: string): Promise<Player> {
    await this.join(code);
    return Player.connect(this, code);
  }
}

/** A connected device. Keeps the latest snapshots, like the web client does. */
export class Player {
  room!: RoomSnapshot;
  game: GameSnapshot | null = null;
  messages: ServerMessage[] = [];
  closed: { code: number } | null = null;
  private waiters: (() => void)[] = [];
  private constructor(
    readonly client: Client,
    readonly ws: WebSocket,
  ) {}

  /** A television: no account, no seat. */
  static screen(server: TestServer, code: string): Promise<Player> {
    return Player.connect(server.client(), `${code}&screen=1`);
  }
  static async connect(client: Client, code: string, headers: Record<string, string> = {}): Promise<Player> {
    const ws = new WebSocket(`ws://${client.server.base}/ws?room=${code}`, {
      headers: { origin: ORIGIN, cookie: client.cookie, ...headers },
    });
    client.server.track(ws);
    const p = new Player(client, ws);
    ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ServerMessage;
      p.messages.push(m);
      if (m.t === 'room') p.room = m.room;
      if (m.t === 'game') p.game = m.game;
      p.wake();
    });
    ws.on('close', (c) => {
      p.closed = { code: c };
      p.wake();
    });
    await new Promise<void>((resolve, reject) => {
      ws.once('open', resolve);
      ws.once('unexpected-response', (_q, res) => reject(new Error(`HTTP ${res.statusCode}`)));
      ws.once('error', reject);
    });
    await p.until(() => p.room !== undefined);
    return p;
  }
  private wake() {
    this.waiters.splice(0).forEach((w) => w());
  }
  async until(ok: () => unknown, ms = 8000): Promise<void> {
    const deadline = Date.now() + ms;
    while (!ok()) {
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`timed out waiting for: ${ok.toString()}`);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.waiters.push(() => (clearTimeout(timer), resolve()));
      });
    }
  }
  get seat(): string {
    return this.room.mySeats[0]!;
  }
  view(seat = this.seat): Json {
    return this.game!.views[seat] as Json;
  }
  raw(data: unknown) {
    this.ws.send(typeof data === 'string' ? data : JSON.stringify(data));
  }
  /** Sends and waits for the verdict. Resolves to the error code, or null when accepted. */
  async send(message: Json): Promise<string | null> {
    const id = (message.id as string | undefined) ?? randomUUID();
    const from = this.messages.length;
    this.raw({ ...message, id });
    const find = () => this.messages.slice(from).find((m) => (m.t === 'ok' || m.t === 'err') && m.id === id);
    await this.until(() => find() ?? this.closed);
    const m = find();
    return m?.t === 'ok' ? null : m?.t === 'err' ? m.code : 'CLOSED';
  }
  cmd(cmd: RoomCommand) {
    return this.send({ t: 'cmd', cmd });
  }
  act(action: Json, opts: { as?: string; step?: number; id?: string } = {}) {
    return this.send({
      t: 'act',
      as: opts.as ?? this.seat,
      step: opts.step ?? this.game!.step,
      action,
      ...(opts.id && { id: opts.id }),
    });
  }
  close() {
    this.ws.close();
  }
}

/** Host plus guests, connected and ready, with a game selected. */
export async function table(server: TestServer, gameId: string, guests: number, config: Json = {}): Promise<Player[]> {
  const host = await server.guest('Host');
  const { code } = await host.ok('POST', '/api/rooms', { gameId });
  const players = [await Player.connect(host, code as string)];
  for (let i = 0; i < guests; i++) players.push(await (await server.guest(`Guest ${i + 1}`)).play(code as string));
  if (Object.keys(config).length) await players[0]!.cmd({ type: 'configure', config });
  for (const p of players.slice(1)) await p.cmd({ type: 'ready', ready: true });
  return players;
}
export async function startGame(players: Player[]) {
  const error = await players[0]!.cmd({ type: 'start' });
  if (error) throw new Error(`start refused: ${error}`);
  await Promise.all(players.map((p) => p.until(() => p.game?.status === 'IN_PROGRESS')));
}
