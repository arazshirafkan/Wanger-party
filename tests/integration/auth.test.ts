import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@wanger/database';
import { ORIGIN, PASSWORD, TestServer } from './server.ts';

let s: TestServer;
let google: Server;
let profile: Record<string, unknown> = {};
let tokenRequest: URLSearchParams | null = null;
beforeAll(async () => {
  // Stand-in for Google, so the whole redirect flow runs for real.
  google = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += String(d)));
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      if (req.url === '/token') {
        tokenRequest = new URLSearchParams(body);
        return res.end(JSON.stringify({ access_token: 'at' }));
      }
      if (req.headers.authorization !== 'Bearer at') res.statusCode = 401;
      res.end(JSON.stringify(profile));
    });
  });
  await new Promise<void>((r) => google.listen(0, '127.0.0.1', r));
  const g = `http://127.0.0.1:${(google.address() as AddressInfo).port}`;
  s = await TestServer.start({
    GOOGLE_CLIENT_ID: 'cid',
    GOOGLE_CLIENT_SECRET: 'sec',
    GOOGLE_TOKEN_URL: `${g}/token`,
    GOOGLE_USERINFO_URL: `${g}/me`,
  });
});
afterAll(async () => {
  await s.stop();
  google.close();
});
const linkToken = (to: string) =>
  s.mails
    .filter((m) => m.to === to)
    .at(-1)!
    .text.match(/#(\S+)/)![1]!;

describe('accounts', () => {
  it('lets a guest in, then keeps their identity when they register', async () => {
    const c = await s.guest('Sara');
    const before = (await c.ok('GET', '/api/me')).user;
    expect(before).toMatchObject({ isGuest: true, displayName: 'Sara', email: null });
    await c.ok('POST', '/api/auth/register', {
      displayName: 'Sara',
      email: 'Sara@Example.com',
      password: PASSWORD,
      acceptedTerms: true,
    });
    const after = (await c.ok('GET', '/api/me')).user;
    expect(after).toMatchObject({ id: before.id, isGuest: false, email: 'sara@example.com', emailVerified: false });
  });
  it('stores only hashes of passwords and session tokens', async () => {
    const c = await s.account();
    const [account] = await s.db
      .select()
      .from(schema.authenticationAccounts)
      .where(eq(schema.authenticationAccounts.userId, c.id));
    expect(account!.passwordHash).toMatch(/^\$argon2id\$/);
    const rows = await s.db.select().from(schema.sessions).where(eq(schema.sessions.userId, c.id));
    expect(c.cookie).not.toContain(rows[0]!.tokenHash);
  });
  it('sets a locked-down cookie', async () => {
    const r = await s.client().request('POST', '/api/auth/guest', { displayName: 'Cookie' });
    expect(String(r.headers['set-cookie'])).toMatch(/HttpOnly.*SameSite=Lax/i);
  });
  it('signs in and out, and the old cookie stops working', async () => {
    const c = await s.account();
    const other = s.client();
    expect((await other.request('POST', '/api/auth/login', { email: c.email, password: 'wrong password' })).code).toBe(
      'INVALID_CREDENTIALS',
    );
    expect(
      (await other.request('POST', '/api/auth/login', { email: 'nobody@example.com', password: 'wrong password' }))
        .code,
    ).toBe('INVALID_CREDENTIALS');
    await other.ok('POST', '/api/auth/login', { email: c.email.toUpperCase(), password: PASSWORD });
    const stolen = other.cookie;
    await other.ok('POST', '/api/auth/logout');
    other.cookie = stolen;
    expect((await other.ok('GET', '/api/me')).user).toBeNull();
  });
  it('locks an account after repeated failures, even for the right password', async () => {
    const c = await s.account();
    for (let i = 0; i < 8; i++)
      await s.client().request('POST', '/api/auth/login', { email: c.email, password: 'guess number x' });
    expect((await s.client().request('POST', '/api/auth/login', { email: c.email, password: PASSWORD })).status).toBe(
      429,
    );
  });
  it('refuses duplicate addresses, weak passwords and missing consent', async () => {
    const c = await s.account();
    const body = { displayName: 'Copy', email: c.email, password: PASSWORD, acceptedTerms: true };
    expect((await s.client().request('POST', '/api/auth/register', body)).code).toBe('EMAIL_TAKEN');
    expect(
      (await s.client().request('POST', '/api/auth/register', { ...body, email: 'n@example.com', password: 'short' }))
        .json.error.params.field,
    ).toBe('password');
    expect(
      (
        await s
          .client()
          .request('POST', '/api/auth/register', { ...body, email: 'n@example.com', acceptedTerms: false })
      ).code,
    ).toBe('VALIDATION');
  });
  it('verifies email once', async () => {
    const c = await s.account();
    const token = linkToken(c.email);
    await s.client().ok('POST', '/api/auth/verify-email', { token });
    expect((await c.ok('GET', '/api/me')).user.emailVerified).toBe(true);
    expect((await s.client().request('POST', '/api/auth/verify-email', { token })).code).toBe('TOKEN_INVALID');
  });
  it('resets a password, ends every session and burns the link', async () => {
    const c = await s.account();
    await s.client().ok('POST', '/api/auth/forgot-password', { email: c.email });
    await expect.poll(() => s.mails.filter((m) => m.to === c.email).length).toBe(2);
    const token = linkToken(c.email);
    await s.client().ok('POST', '/api/auth/reset-password', { token, password: 'a brand new password' });
    expect((await c.ok('GET', '/api/me')).user).toBeNull();
    expect(
      (await s.client().request('POST', '/api/auth/reset-password', { token, password: 'another password' })).code,
    ).toBe('TOKEN_INVALID');
    await s.client().ok('POST', '/api/auth/login', { email: c.email, password: 'a brand new password' });
    // Unknown addresses get the same answer.
    expect(
      (await s.client().request('POST', '/api/auth/forgot-password', { email: 'nobody@example.com' })).status,
    ).toBe(204);
  });
  it('lists and revokes sessions, but only your own', async () => {
    const a = await s.account();
    const second = s.client();
    await second.ok('POST', '/api/auth/login', { email: a.email, password: PASSWORD });
    const { items } = await a.ok('GET', '/api/me/sessions');
    expect(items).toHaveLength(2);
    const target = items.find((x: { current: boolean }) => !x.current).id;
    await (await s.account()).ok('DELETE', `/api/me/sessions/${target}`);
    expect((await second.ok('GET', '/api/me')).user).not.toBeNull();
    await a.ok('DELETE', `/api/me/sessions/${target}`);
    expect((await second.ok('GET', '/api/me')).user).toBeNull();
  });
  it('deletes an account after confirming the password', async () => {
    const c = await s.account();
    expect((await c.request('DELETE', '/api/me', { password: 'nope' })).code).toBe('INVALID_CREDENTIALS');
    await c.ok('DELETE', '/api/me', { password: PASSWORD });
    expect(await s.db.select().from(schema.users).where(eq(schema.users.id, c.id))).toHaveLength(0);
  });
});

describe('google sign-in', () => {
  async function signIn(c = s.client(), tamper?: (state: string) => string) {
    const start = await c.request('GET', '/api/auth/google');
    const url = new URL(String(start.headers.location));
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    const state = url.searchParams.get('state')!;
    const oauthCookie = c.cookie;
    const back = await s.app.inject({
      url: `/api/auth/google/callback?code=abc&state=${tamper ? tamper(state) : state}`,
      headers: { cookie: oauthCookie },
    });
    const session = back.cookies.find((x: { name: string }) => x.name === 'wanger');
    c.cookie = session ? `wanger=${session.value}` : '';
    return { c, location: String(back.headers.location) };
  }
  it('creates an account with a verified address, and finds it again', async () => {
    profile = { sub: 'g1', email: 'New@Example.com', email_verified: true, name: 'Nina' };
    const { c, location } = await signIn();
    expect(location).toBe(`${ORIGIN}/`);
    expect(tokenRequest!.get('code_verifier')).toBeTruthy();
    const first = (await c.ok('GET', '/api/me')).user;
    expect(first).toMatchObject({
      displayName: 'Nina',
      email: 'new@example.com',
      emailVerified: true,
      providers: ['google'],
    });
    expect((await (await signIn()).c.ok('GET', '/api/me')).user.id).toBe(first.id);
  });
  it('refuses a forged state', async () => {
    const { c, location } = await signIn(s.client(), () => 'forged');
    expect(location).toContain('error=OAUTH_FAILED');
    expect(c.cookie).toBe('');
  });
  it('never links to an unconfirmed address, which prevents pre-registration takeover', async () => {
    const victim = await s.account();
    profile = { sub: 'g2', email: victim.email, email_verified: true };
    expect((await signIn()).location).toContain('error=EMAIL_TAKEN');
    await s.client().ok('POST', '/api/auth/verify-email', { token: linkToken(victim.email) });
    const { c } = await signIn();
    expect((await c.ok('GET', '/api/me')).user.id).toBe(victim.id);
  });
});

describe('request protection', () => {
  it('blocks cross-site and header-less writes', async () => {
    const c = await s.guest();
    expect((await c.request('POST', '/api/rooms', {}, { origin: 'https://evil.example' })).code).toBe('BAD_ORIGIN');
    expect((await c.request('POST', '/api/rooms', {}, { 'x-requested-with': '' })).code).toBe('BAD_ORIGIN');
  });
  it('sends strict security headers', async () => {
    const r = await s.client().request('GET', '/api/config');
    const csp = String(r.headers['content-security-policy']);
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-request-id']).toBeTruthy();
  });
  it('treats hostile input as text', async () => {
    const evil = `'); drop--`;
    const c = await s.guest(evil);
    expect((await c.ok('GET', '/api/me')).user.displayName).toBe(evil);
    expect((await c.request('GET', `/api/rooms/${encodeURIComponent("' or 1=1")}`)).status).toBe(404);
    const admin = await s.account('Boss', 'admin');
    const r = await admin.ok('GET', `/api/admin/users?status=guest&q=${encodeURIComponent("%' or '1'='1")}`);
    expect(r.items).toEqual([]);
  });
  it('limits how fast guests can be created', async () => {
    const strict = await TestServer.start({ RATE_LIMIT_SCALE: '1' });
    const codes: number[] = [];
    for (let i = 0; i < 42; i++)
      codes.push((await strict.client().request('POST', '/api/auth/guest', { displayName: `Bot ${i}` })).status);
    expect(codes.slice(0, 40).every((x) => x === 201)).toBe(true);
    expect(codes.at(-1)).toBe(429);
    await strict.stop();
  });
  it('reports health and readiness, and hides metrics without a token', async () => {
    expect((await s.client().request('GET', '/healthz')).json.status).toBe('ok');
    expect((await s.client().request('GET', '/readyz')).json).toMatchObject({ status: 'ready', database: true });
    expect((await s.client().request('GET', '/metrics')).status).toBe(404);
  });
});
