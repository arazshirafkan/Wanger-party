import { createHash } from 'node:crypto';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AppError,
  containsBlockedText,
  emailOnlySchema,
  guestSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
  type Locale,
} from '@wanger/shared';
import { schema, type Tx } from '@wanger/database';
import type { Services } from '../services.ts';
import { hashPassword, randomToken, safeEqual, sha256, verifyPassword } from '../lib/crypto.ts';
import { parse } from '../lib/http.ts';
import { Limiter } from '../lib/limiter.ts';
import { accountMail } from '../lib/mailer.ts';

const { users, userProfiles, userPreferences, authenticationAccounts: accounts, authTokens } = schema;
const HOUR = 3_600_000;

export async function createUser(
  db: Tx,
  u: { displayName: string; avatar: string; locale: Locale; email?: string; verified?: boolean },
): Promise<string> {
  const [row] = await db
    .insert(users)
    .values({ isGuest: !u.email, email: u.email ?? null, emailVerifiedAt: u.verified ? new Date() : null })
    .returning({ id: users.id });
  await db.insert(userProfiles).values({ userId: row!.id, displayName: u.displayName, avatar: u.avatar });
  await db.insert(userPreferences).values({ userId: row!.id, locale: u.locale });
  return row!.id;
}

export function authRoutes(app: FastifyInstance, { db, env, mailer, metrics, content }: Services): void {
  const scale = env.RATE_LIMIT_SCALE;
  const limit = (max: number, timeWindow: string) => ({ config: { rateLimit: { max: max * scale, timeWindow } } });
  /** Per-account throttle on top of the per-address one, against distributed guessing. */
  const failures = new Limiter(8, 15 * 60_000);

  const findByEmail = async (email: string) =>
    (
      await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
    )[0];
  async function issueToken(userId: string, purpose: 'verify' | 'reset', lifetime: number): Promise<string> {
    const token = randomToken();
    await db.delete(authTokens).where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose)));
    await db
      .insert(authTokens)
      .values({ tokenHash: sha256(token), userId, purpose, expiresAt: new Date(Date.now() + lifetime) });
    return token;
  }
  /** Single use: the update claims the token atomically. */
  async function redeemToken(tx: Tx, token: string, purpose: 'verify' | 'reset'): Promise<string> {
    const [row] = await tx
      .update(authTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(authTokens.tokenHash, sha256(token)),
          eq(authTokens.purpose, purpose),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, new Date()),
        ),
      )
      .returning({ userId: authTokens.userId });
    if (!row) throw new AppError('TOKEN_INVALID', 400);
    return row.userId;
  }
  async function sendVerification(userId: string, email: string, locale: Locale, req: FastifyRequest) {
    if (!mailer.available) return;
    const token = await issueToken(userId, 'verify', 24 * HOUR);
    await mailer
      .send(accountMail('verify', locale, email, `${env.PUBLIC_URL}/verify-email#${token}`))
      .catch((err: unknown) => req.log.error({ err }, 'verification email failed'));
  }

  app.post('/api/auth/guest', limit(40, '10 minutes'), async (req, reply) => {
    const body = parse(guestSchema, req.body);
    if (containsBlockedText(body.displayName)) throw new AppError('TEXT_BLOCKED');
    if (req.user) return reply.status(204).send();
    const id = await createUser(db, body);
    await app.auth.start(req, reply, id);
    metrics.track('guest_created');
    return reply.status(201).send({ id });
  });

  app.post('/api/auth/register', limit(10, '10 minutes'), async (req, reply) => {
    const body = parse(registerSchema, req.body);
    if (!content.flag('registration')) throw new AppError('FEATURE_DISABLED', 403);
    if (containsBlockedText(body.displayName)) throw new AppError('TEXT_BLOCKED');
    if (req.user && !req.user.isGuest) throw new AppError('CONFLICT', 409);
    if (await findByEmail(body.email)) throw new AppError('EMAIL_TAKEN', 409);
    const passwordHash = await hashPassword(body.password);
    const id = await db
      .transaction(async (tx) => {
        let userId = req.user?.id;
        if (userId) {
          // A guest who signs up keeps their history.
          await tx.update(users).set({ isGuest: false, email: body.email }).where(eq(users.id, userId));
          await tx
            .update(userProfiles)
            .set({ displayName: body.displayName, avatar: body.avatar })
            .where(eq(userProfiles.userId, userId));
        } else userId = await createUser(tx, body);
        await tx.insert(accounts).values({ userId, provider: 'password', providerAccountId: userId, passwordHash });
        await app.auth.start(req, reply, userId, tx);
        return userId;
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e)) throw new AppError('EMAIL_TAKEN', 409);
        throw e;
      });
    await sendVerification(id, body.email, body.locale, req);
    metrics.track('account_created');
    return reply.status(201).send({ id });
  });

  app.post('/api/auth/login', limit(20, '5 minutes'), async (req, reply) => {
    const { email, password } = parse(loginSchema, req.body);
    if (failures.blocked(email)) throw new AppError('RATE_LIMITED', 429);
    const user = await findByEmail(email);
    const [account] = user
      ? await db
          .select()
          .from(accounts)
          .where(and(eq(accounts.userId, user.id), eq(accounts.provider, 'password')))
      : [];
    if (!(await verifyPassword(account?.passwordHash, password))) {
      failures.hit(email);
      throw new AppError('INVALID_CREDENTIALS', 401);
    }
    failures.clear(email);
    if (user!.suspendedUntil && user!.suspendedUntil > new Date()) throw new AppError('ACCOUNT_SUSPENDED', 403);
    await app.auth.start(req, reply, user!.id);
    return { id: user!.id };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    if (req.user) await app.auth.end(reply, req.user.sessionId);
    return reply.status(204).send();
  });

  app.post('/api/auth/forgot-password', limit(5, '15 minutes'), async (req, reply) => {
    const { email } = parse(emailOnlySchema, req.body);
    if (!mailer.available) throw new AppError('EMAIL_UNAVAILABLE', 503);
    const user = await findByEmail(email);
    if (user) {
      const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, user.id));
      const token = await issueToken(user.id, 'reset', HOUR);
      // Not awaited: response time must not depend on whether the account exists.
      void mailer
        .send(accountMail('reset', prefs?.locale ?? 'en', email, `${env.PUBLIC_URL}/reset-password#${token}`))
        .catch((err: unknown) => req.log.error({ err }, 'reset email failed'));
    }
    return reply.status(204).send();
  });
  app.post('/api/auth/reset-password', limit(10, '15 minutes'), async (req, reply) => {
    const { token, password } = parse(resetPasswordSchema, req.body);
    const passwordHash = await hashPassword(password);
    await db.transaction(async (tx) => {
      const userId = await redeemToken(tx, token, 'reset');
      await tx
        .insert(accounts)
        .values({ userId, provider: 'password', providerAccountId: userId, passwordHash })
        .onConflictDoUpdate({
          target: [accounts.userId, accounts.provider],
          set: { passwordHash, updatedAt: new Date() },
        });
      // Following the emailed link also proves ownership of the address.
      await tx
        .update(users)
        .set({ emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` })
        .where(eq(users.id, userId));
      await app.auth.endAll(userId, undefined, tx);
    });
    return reply.status(204).send();
  });
  app.post('/api/auth/verify-email', limit(20, '15 minutes'), async (req, reply) => {
    const { token } = parse(tokenSchema, req.body);
    await db.transaction(async (tx) => {
      const userId = await redeemToken(tx, token, 'verify');
      await tx.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
    });
    return reply.status(204).send();
  });
  app.post('/api/auth/resend-verification', limit(3, '15 minutes'), async (req, reply) => {
    if (!req.user) throw new AppError('UNAUTHENTICATED', 401);
    if (!mailer.available) throw new AppError('EMAIL_UNAVAILABLE', 503);
    const [user] = await db.select().from(users).where(eq(users.id, req.user.id));
    const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, req.user.id));
    if (user?.email && !user.emailVerifiedAt) await sendVerification(user.id, user.email, prefs?.locale ?? 'en', req);
    return reply.status(204).send();
  });

  // ── Google: authorization code flow with PKCE ─────────────────────────────
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return;
  const STATE_COOKIE = 'wanger_oauth';
  const redirectUri = `${env.PUBLIC_URL}/api/auth/google/callback`;
  const cookieOptions = {
    httpOnly: true,
    secure: env.PUBLIC_URL.startsWith('https://'),
    sameSite: 'lax' as const,
    path: '/api/auth/google',
    maxAge: 600,
  };

  app.get('/api/auth/google', limit(20, '5 minutes'), async (_req, reply) => {
    const state = randomToken(24);
    const verifier = randomToken(48);
    void reply.setCookie(STATE_COOKIE, `${state}.${verifier}`, cookieOptions);
    const url = new URL(env.GOOGLE_AUTH_URL);
    url.search = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return reply.redirect(url.toString());
  });

  app.get('/api/auth/google/callback', limit(20, '5 minutes'), async (req, reply) => {
    const [state, verifier] = (req.cookies[STATE_COOKIE] ?? '').split('.');
    void reply.clearCookie(STATE_COOKIE, cookieOptions);
    try {
      const query = parse(
        z.object({ code: z.string().min(1).max(2000), state: z.string().min(1).max(200) }),
        req.query,
      );
      if (!state || !verifier || !safeEqual(state, query.state)) throw new AppError('OAUTH_FAILED');
      const profile = await fetchGoogleProfile(query.code, verifier);
      await signInWithGoogle(profile, req, reply);
      return await reply.redirect(`${env.PUBLIC_URL}/`);
    } catch (e) {
      const code = e instanceof AppError ? e.code : 'OAUTH_FAILED';
      if (!(e instanceof AppError)) req.log.warn({ err: e }, 'google sign-in failed');
      return reply.redirect(`${env.PUBLIC_URL}/sign-in?error=${code}`);
    }
  });

  const googleProfile = z.object({
    sub: z.string().min(1),
    email: z.email(),
    email_verified: z.boolean(),
    name: z.string().optional(),
  });
  async function fetchGoogleProfile(code: string, verifier: string) {
    const signal = AbortSignal.timeout(8000);
    const tokenResponse = await fetch(env.GOOGLE_TOKEN_URL, {
      method: 'POST',
      signal,
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID!,
        client_secret: env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }),
    });
    if (!tokenResponse.ok) throw new AppError('OAUTH_FAILED');
    const { access_token } = z.object({ access_token: z.string() }).parse(await tokenResponse.json());
    const info = await fetch(env.GOOGLE_USERINFO_URL, { headers: { authorization: `Bearer ${access_token}` }, signal });
    if (!info.ok) throw new AppError('OAUTH_FAILED');
    return googleProfile.parse(await info.json());
  }
  async function signInWithGoogle(profile: z.infer<typeof googleProfile>, req: FastifyRequest, reply: FastifyReply) {
    if (!profile.email_verified) throw new AppError('OAUTH_FAILED');
    const email = profile.email.toLowerCase();
    await db.transaction(async (tx) => {
      const [linked] = await tx
        .select()
        .from(accounts)
        .where(and(eq(accounts.provider, 'google'), eq(accounts.providerAccountId, profile.sub)));
      let userId = linked?.userId;
      if (!userId) {
        const owner = (
          await tx
            .select()
            .from(users)
            .where(sql`lower(${users.email}) = ${email}`)
        )[0];
        const current = req.user;
        if (current && !current.isGuest) userId = current.id;
        else if (owner) {
          // Only a confirmed address may be linked automatically. Otherwise someone could
          // pre-register a victim's address and be handed their account later.
          if (!owner.emailVerifiedAt) throw new AppError('EMAIL_TAKEN', 409);
          userId = owner.id;
        } else if (current) {
          userId = current.id;
          await tx
            .update(users)
            .set({ isGuest: false, email, emailVerifiedAt: new Date() })
            .where(eq(users.id, userId));
        } else {
          if (!content.flag('registration')) throw new AppError('FEATURE_DISABLED', 403);
          const name = (profile.name ?? '').slice(0, 24).trim();
          const displayName = name.length >= 2 && !containsBlockedText(name) ? name : 'Player';
          userId = await createUser(tx, { displayName, avatar: 'fox', locale: 'en', email, verified: true });
        }
        await tx.insert(accounts).values({ userId, provider: 'google', providerAccountId: profile.sub });
      }
      const [user] = await tx.select().from(users).where(eq(users.id, userId));
      if (user!.suspendedUntil && user!.suspendedUntil > new Date()) throw new AppError('ACCOUNT_SUSPENDED', 403);
      await app.auth.start(req, reply, userId, tx);
    });
  }
}

export const isUniqueViolation = (e: unknown): boolean => {
  const code = (x: unknown) => (x as { code?: string } | undefined)?.code;
  return code(e) === '23505' || code((e as { cause?: unknown }).cause) === '23505';
};
