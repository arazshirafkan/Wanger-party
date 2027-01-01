import { z } from 'zod';

const list = z
  .string()
  .default('')
  .transform((s) =>
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  );
const optional = z
  .string()
  .optional()
  .transform((s) => s || undefined);
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(4000),
    HOST: z.string().default('0.0.0.0'),
    DATABASE_URL: z.string().min(1),
    DATABASE_POOL: z.coerce.number().int().min(1).max(100).default(10),
    PUBLIC_URL: z
      .url()
      .default('http://localhost:5173')
      .transform((s) => s.replace(/\/$/, '')),
    ALLOWED_ORIGINS: list,
    COOKIE_SECRET: optional,
    /** Addresses of reverse proxies whose X-Forwarded-For is believed, e.g. "loopback,uniquelocal". */
    TRUST_PROXY: optional,
    SMTP_URL: optional,
    MAIL_FROM: z.string().default('Wanger Party <no-reply@example.com>'),
    /** Shown on the contact page. */
    CONTACT_EMAIL: optional.pipe(z.email().optional()),
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    /** Overridable so tests can run the full OAuth flow against a local stand-in. */
    GOOGLE_AUTH_URL: z.string().default('https://accounts.google.com/o/oauth2/v2/auth'),
    GOOGLE_TOKEN_URL: z.string().default('https://oauth2.googleapis.com/token'),
    GOOGLE_USERINFO_URL: z.string().default('https://openidconnect.googleapis.com/v1/userinfo'),
    METRICS_TOKEN: optional,
    /** Receives unexpected errors as JSON, for alerting or an error tracker. */
    ERROR_WEBHOOK_URL: optional.pipe(z.url().optional()),
    WEB_DIST: optional,
    LOG_LEVEL: z.string().default('info'),
    /** Multiplies request limits. Only for load tests; refused in production. */
    RATE_LIMIT_SCALE: z.coerce.number().min(1).default(1),
    MAX_ROOMS: z.coerce.number().int().default(2000),
  })
  .superRefine((e, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (e.NODE_ENV !== 'production') return;
    if (!e.PUBLIC_URL.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(e.PUBLIC_URL))
      fail('PUBLIC_URL', 'must be https in production');
    if ((e.COOKIE_SECRET?.length ?? 0) < 32) fail('COOKIE_SECRET', 'must be at least 32 characters in production');
    if (e.RATE_LIMIT_SCALE !== 1) fail('RATE_LIMIT_SCALE', 'must not be changed in production');
  });
export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (parsed.success) return parsed.data;
  // Names only. Values may be secrets.
  const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment:\n${lines.join('\n')}`);
}
