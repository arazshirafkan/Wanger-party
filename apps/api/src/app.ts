import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import fastifyStatic from '@fastify/static';
import { sql } from 'drizzle-orm';
import Fastify, { type FastifyInstance } from 'fastify';
import { AppError } from '@wanger/shared';
import type { Db } from '@wanger/database';
import type { Env } from './config/env.ts';
import { ContentService } from './lib/content.ts';
import { safeEqual } from './lib/crypto.ts';
import { createMailer, type Mailer } from './lib/mailer.ts';
import { Metrics } from './lib/metrics.ts';
import { adminRoutes } from './modules/admin.ts';
import { authRoutes } from './modules/auth.ts';
import { catalogRoutes } from './modules/catalog.ts';
import { meRoutes } from './modules/me.ts';
import { roomRoutes } from './modules/rooms.ts';
import { socialRoutes } from './modules/social.ts';
import { tournamentRoutes } from './modules/tournaments.ts';
import { security } from './plugins/security.ts';
import { sessionPlugin } from './plugins/session.ts';
import { RoomManager } from './realtime/manager.ts';
import { socketRoutes } from './realtime/socket.ts';
import type { Services } from './services.ts';

declare module 'fastify' {
  interface FastifyInstance {
    services: Services;
  }
}

export async function buildApp(env: Env, db: Db, overrides: { mailer?: Mailer } = {}): Promise<FastifyInstance> {
  const app: FastifyInstance = Fastify({
    logger:
      env.LOG_LEVEL === 'silent'
        ? false
        : {
            level: env.LOG_LEVEL,
            // Cookies and tokens must never reach the logs.
            redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
            serializers: {
              req: (r: { method: string; url: string }) => ({ method: r.method, url: r.url.split('?')[0] }),
            },
          },
    genReqId: () => randomUUID(),
    trustProxy: env.TRUST_PROXY ?? false,
    bodyLimit: 64 * 1024,
  });
  const content = new ContentService(db);
  await content.refresh();
  const metrics = new Metrics();
  const rooms = new RoomManager(db, content, metrics, app.log, env.MAX_ROOMS);
  const services: Services = {
    env,
    db,
    content,
    metrics,
    rooms,
    mailer: overrides.mailer ?? createMailer(env, app.log),
  };
  app.decorate('services', services);

  await app.register(security, { env });
  await app.register(sessionPlugin, { db, env });
  await socketRoutes(app, services);
  for (const routes of [authRoutes, meRoutes, catalogRoutes, roomRoutes, socialRoutes, tournamentRoutes, adminRoutes])
    routes(app, services);

  /** Process is up. Does not touch dependencies, so a database blip does not restart it. */
  app.get('/healthz', { logLevel: 'silent' }, async () => ({ status: 'ok' }));
  /** Ready for traffic: the database answers and the realtime layer is running. */
  let draining = false;
  app.get('/readyz', { logLevel: 'silent' }, async (_req, reply) => {
    const database = await db.execute(sql`select 1`).then(
      () => true,
      () => false,
    );
    const ok = database && !draining;
    return reply.status(ok ? 200 : 503).send({ status: ok ? 'ready' : 'unavailable', database, websocket: !draining });
  });
  app.get('/metrics', { logLevel: 'silent' }, async (req, reply) => {
    const given = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
    if (!env.METRICS_TOKEN || !safeEqual(given, env.METRICS_TOKEN)) throw new AppError('NOT_FOUND', 404);
    return reply
      .type('text/plain; version=0.0.4')
      .send(
        metrics.render({
          ...rooms.stats(),
          uptime_seconds: Math.round(process.uptime()),
          memory_bytes: process.memoryUsage().rss,
        }),
      );
  });

  const webDist = env.WEB_DIST;
  if (webDist && existsSync(webDist)) {
    await app.register(fastifyStatic, {
      root: webDist,
      wildcard: false,
      index: false,
      setHeaders: (res, path) => {
        // Hashed files never change; the page itself must always be revalidated.
        void res.header(
          'cache-control',
          path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        );
      },
    });
  }
  app.setNotFoundHandler((req, reply) => {
    const isPage =
      (req.method === 'GET' || req.method === 'HEAD') &&
      !req.url.startsWith('/api/') &&
      !/\.[a-z0-9]+$/i.test(req.url.split('?')[0]!);
    if (webDist && isPage) return reply.header('cache-control', 'no-cache').sendFile('index.html');
    return reply.status(404).send({ error: { code: 'NOT_FOUND' } });
  });

  const flush = setInterval(
    () => void metrics.flush(db).catch((err: unknown) => app.log.error({ err }, 'metrics flush failed')),
    60_000,
  );
  flush.unref();
  app.addHook('preClose', async () => {
    draining = true;
    clearInterval(flush);
    await rooms.shutdown();
    await metrics.flush(db).catch(() => undefined);
  });
  return app;
}
