import websocket from '@fastify/websocket';
import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import { z } from 'zod';
import { AppError, clientMessageSchema, roomCodeSchema, type ServerMessage } from '@wanger/shared';
import { allowedOrigins } from '../plugins/security.ts';
import { parse, requireUser } from '../lib/http.ts';
import type { Services } from '../services.ts';
import { errorCode, type Connection } from './room.ts';

const MAX_MESSAGE_BYTES = 16 * 1024;
/** A client this far behind is dropped; it reconnects and gets a fresh snapshot. */
const MAX_BUFFERED_BYTES = 1024 * 1024;
const HEARTBEAT_MS = 15_000;
const RATE = { perSecond: 30, burst: 90 };
const MAX_CONNECTIONS_PER_USER = 6;
const MAX_ERRORS = 50;

export async function socketRoutes(app: FastifyInstance, services: Services): Promise<void> {
  const { env, rooms, metrics } = services;
  const origins = allowedOrigins(env);
  const perUser = new Map<string, number>();
  const lastSeen = new Map<string, number>();

  await app.register(websocket, { options: { maxPayload: MAX_MESSAGE_BYTES, perMessageDeflate: false } });

  app.get(
    '/ws',
    {
      websocket: true,
      config: { rateLimit: { max: 60 * env.RATE_LIMIT_SCALE, timeWindow: '1 minute' } },
      // Runs before the upgrade, so a refused client gets a plain HTTP error.
      preValidation: async (req) => {
        // Browsers always send Origin on WebSocket requests. This stops other sites
        // from opening a socket with the visitor's cookie.
        if (!req.headers.origin || !origins.has(req.headers.origin)) throw new AppError('BAD_ORIGIN', 403);
        const user = requireUser(req);
        const { room: code } = parse(z.object({ room: roomCodeSchema }), req.query);
        const room = await rooms.find(code);
        // Same answer for "no such room" and "not yours", so codes cannot be probed here.
        if (!room?.isMember(user.id)) throw new AppError('NOT_IN_ROOM', 403);
        if ((perUser.get(user.id) ?? 0) >= MAX_CONNECTIONS_PER_USER) throw new AppError('RATE_LIMITED', 429);
      },
    },
    async (socket: WebSocket, req) => {
      const user = req.user!;
      const { room: code } = parse(z.object({ room: roomCodeSchema }), req.query);
      const early: string[] = [];
      let ready: ((raw: string) => void) | null = null;
      socket.on('message', (data, isBinary) => {
        if (isBinary) return socket.close(1003);
         
        const raw = data.toString();
        if (ready) ready(raw);
        else if (early.length < 10) early.push(raw);
      });
      const room = await rooms.find(code);
      if (!room?.isMember(user.id) || socket.readyState !== socket.OPEN) return socket.close(1008);

      const conn: Connection = {
        userId: user.id,
        send(message: ServerMessage) {
          if (socket.readyState !== socket.OPEN) return;
          if (socket.bufferedAmount > MAX_BUFFERED_BYTES) {
            metrics.track('slow_client');
            return socket.terminate();
          }
          socket.send(JSON.stringify(message));
        },
        close(reason) {
          this.send({ t: 'closed', reason });
          socket.close(1000, reason);
        },
      };

      let tokens = RATE.burst;
      let refilledAt = Date.now();
      let errors = 0;
      let alive = true;
      ready = (raw) => {
        const now = Date.now();
        tokens = Math.min(RATE.burst, tokens + ((now - refilledAt) / 1000) * RATE.perSecond * env.RATE_LIMIT_SCALE);
        refilledAt = now;
        if (tokens < 1) return socket.close(1008, 'rate');
        tokens--;
        let id: string | null = null;
        try {
          const body: unknown = JSON.parse(raw);
          if (body && typeof body === 'object' && 'id' in body && typeof body.id === 'string')
            id = body.id.slice(0, 64);
          const parsed = clientMessageSchema.safeParse(body);
          if (!parsed.success) throw new AppError('INVALID_ACTION');
          room.handle(conn, parsed.data);
        } catch (e) {
          const code = e instanceof SyntaxError ? 'INVALID_ACTION' : errorCode(e);
          if (code === 'INTERNAL') {
            req.log.error({ err: e, game: room.data.gameId }, 'room message failed');
            metrics.track('game_error', room.data.gameId ?? '');
          }
          conn.send({ t: 'err', id, code, ...(e instanceof AppError && e.params && { params: e.params }) });
          // Honest clients rarely send malformed messages.
          if (code === 'INVALID_ACTION' && ++errors > MAX_ERRORS) socket.close(1008, 'errors');
        }
      };

      perUser.set(user.id, (perUser.get(user.id) ?? 0) + 1);
      const key = `${user.id}:${code}`;
      if (lastSeen.has(key)) metrics.track('reconnected');
      socket.on('pong', () => (alive = true));
      const heartbeat = setInterval(() => {
        if (!alive) return socket.terminate();
        alive = false;
        socket.ping();
      }, HEARTBEAT_MS);
      socket.on('error', () => socket.terminate());
      socket.on('close', () => {
        clearInterval(heartbeat);
        const left = (perUser.get(user.id) ?? 1) - 1;
        if (left > 0) perUser.set(user.id, left);
        else perUser.delete(user.id);
        lastSeen.set(key, Date.now());
        if (lastSeen.size > 10_000) lastSeen.delete(lastSeen.keys().next().value!);
        room.disconnect(conn);
      });
      room.connect(conn);
      for (const raw of early.splice(0)) ready(raw);
    },
  );
}
