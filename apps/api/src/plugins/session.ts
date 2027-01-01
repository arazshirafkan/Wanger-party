import { and, eq, gt, ne } from 'drizzle-orm';
import fp from 'fastify-plugin';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { schema, type Db, type Tx } from '@wanger/database';
import type { Env } from '../config/env.ts';
import { randomToken, sha256 } from '../lib/crypto.ts';
import type { AuthUser } from '../lib/http.ts';

const DAY = 86_400_000;
const LIFETIME_MS = 30 * DAY;
const { sessions, userActivity, users, userProfiles } = schema;
const dayOf = (d: Date) => d.toISOString().slice(0, 10);

declare module 'fastify' {
  interface FastifyInstance {
    auth: SessionService;
  }
}

export class SessionService {
  readonly cookieName: string;
  private secure: boolean;
  constructor(
    private db: Db,
    env: Env,
  ) {
    this.secure = env.PUBLIC_URL.startsWith('https://');
    // The __Host- prefix makes browsers refuse a cookie set by a subdomain.
    this.cookieName = this.secure ? '__Host-wanger' : 'wanger';
  }
  async resolve(token: string | undefined): Promise<AuthUser | null> {
    if (!token || token.length > 100) return null;
    const [row] = await this.db
      .select({ s: sessions, u: users, p: userProfiles })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())));
    if (!row) return null;
    // Sliding expiry, written once per calendar day to keep reads cheap.
    const now = new Date();
    if (dayOf(now) !== dayOf(row.s.lastUsedAt)) {
      await this.db
        .insert(userActivity)
        .values({ userId: row.u.id, day: dayOf(now) })
        .onConflictDoNothing();
      await this.db
        .update(sessions)
        .set({ lastUsedAt: now, expiresAt: new Date(now.getTime() + LIFETIME_MS) })
        .where(eq(sessions.id, row.s.id));
      await this.db.update(users).set({ lastSeenAt: now }).where(eq(users.id, row.u.id));
    }
    return {
      id: row.u.id,
      role: row.u.role,
      isGuest: row.u.isGuest,
      sessionId: row.s.id,
      displayName: row.p.displayName,
      avatar: row.p.avatar,
      suspendedUntil: row.u.suspendedUntil,
    };
  }
  /** Always issues a new token, so a pre-login session can never be reused. */
  async start(req: FastifyRequest, reply: FastifyReply, userId: string, db: Tx = this.db): Promise<void> {
    if (req.user) await db.delete(sessions).where(eq(sessions.id, req.user.sessionId));
    const token = randomToken();
    await db
      .insert(sessions)
      .values({
        tokenHash: sha256(token),
        userId,
        userAgent: (req.headers['user-agent'] ?? '').slice(0, 200),
        expiresAt: new Date(Date.now() + LIFETIME_MS),
      });
    await db
      .insert(userActivity)
      .values({ userId, day: dayOf(new Date()) })
      .onConflictDoNothing();
    void reply.setCookie(this.cookieName, token, {
      httpOnly: true,
      secure: this.secure,
      sameSite: 'lax',
      path: '/',
      maxAge: LIFETIME_MS / 1000,
    });
  }
  async end(reply: FastifyReply, sessionId: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.id, sessionId));
    void reply.clearCookie(this.cookieName, { path: '/', secure: this.secure, httpOnly: true, sameSite: 'lax' });
  }
  async endAll(userId: string, except?: string, db: Tx = this.db): Promise<void> {
    await db.delete(sessions).where(and(eq(sessions.userId, userId), except ? ne(sessions.id, except) : undefined));
  }
}

export const sessionPlugin = fp<{ db: Db; env: Env }>(async (app, { db, env }) => {
  app.decorate('auth', new SessionService(db, env));
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/api/') || req.url.startsWith('/ws'))
      req.user = await app.auth.resolve(req.cookies[app.auth.cookieName]);
  });
});
