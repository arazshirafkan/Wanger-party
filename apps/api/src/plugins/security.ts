import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fp from 'fastify-plugin';
import { ZodError } from 'zod';
import { AppError } from '@wanger/shared';
import type { Env } from '../config/env.ts';

export const allowedOrigins = (env: Env): Set<string> =>
  new Set([new URL(env.PUBLIC_URL).origin, ...env.ALLOWED_ORIGINS]);

export const security = fp<{ env: Env }>(async (app, { env }) => {
  const origins = allowedOrigins(env);
  const https = env.PUBLIC_URL.startsWith('https://');
  await app.register(cookie, { secret: env.COOKIE_SECRET });
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        // React sets a few dynamic styles (positions, progress) through style attributes.
        styleSrc: ["'self'"],
        styleSrcAttr: ["'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'", ...[...origins].map((o) => o.replace(/^http/, 'ws'))],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        ...(https && { upgradeInsecureRequests: [] }),
      },
    },
    strictTransportSecurity: https ? { maxAge: 31_536_000, includeSubDomains: false } : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
  });
  await app.register(rateLimit, {
    global: true,
    max: 300 * env.RATE_LIMIT_SCALE,
    timeWindow: '1 minute',
    errorResponseBuilder: () => new AppError('RATE_LIMITED', 429),
  });

  // CSRF: cookies are SameSite=Lax, and state-changing requests also need a custom
  // header (which forces a CORS preflight) and a known Origin when one is sent.
  app.addHook('onRequest', async (req) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
    const { origin } = req.headers;
    if (origin && !origins.has(origin)) throw new AppError('BAD_ORIGIN', 403);
    if (req.headers['x-requested-with'] !== 'wanger') throw new AppError('BAD_ORIGIN', 403);
  });
  app.addHook('onSend', async (req, reply) => {
    void reply.header('x-request-id', req.id);
    if (req.url.startsWith('/api/') && !reply.hasHeader('cache-control'))
      void reply.header('cache-control', 'no-store');
  });

  app.setErrorHandler((error, req, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.status).send({ error: { code: error.code, params: error.params } });
    }
    if (error instanceof ZodError) return reply.status(400).send({ error: { code: 'VALIDATION' } });
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status >= 400 && status < 500)
      return reply.status(status).send({ error: { code: status === 429 ? 'RATE_LIMITED' : 'VALIDATION' } });
    req.log.error({ err: error }, 'unhandled error');
    return reply.status(500).send({ error: { code: 'INTERNAL', requestId: req.id } });
  });
});
