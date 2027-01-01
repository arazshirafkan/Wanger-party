# Deployment

**Nothing has been deployed yet.** The container image was built and run with Docker Compose: migration, sign-up, first
administrator, a room surviving a restart, and the read-only file system were checked. CI repeats the start-up check.

## What it needs

- One container, one instance (rooms live in its memory; see [architecture.md](architecture.md#rooms)).
- PostgreSQL 16 or newer. CI runs on 17.
- WebSocket support in whatever sits in front, and https.
- Always on, or players wait for it to wake.

## Settings

`.env.example` explains each variable. Production needs `DATABASE_URL`, `PUBLIC_URL` (https) and `COOKIE_SECRET` (32+
characters). Behind a proxy set `TRUST_PROXY`, otherwise every visitor shares one rate limit. Without `SMTP_URL` password
recovery and email confirmation are unavailable. Google sign-in needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, with
`<PUBLIC_URL>/api/auth/google/callback` as the redirect address. `ERROR_WEBHOOK_URL` receives unexpected errors as JSON, for
alerts or an error tracker; only a local stand-in has been tried.

## One server with Docker Compose

1. Put `POSTGRES_PASSWORD`, `COOKIE_SECRET`, `APP_URL=https://play.example.com` and `TRUST_PROXY=uniquelocal` in `.env`.
2. `docker compose up --build -d`. The app listens on `127.0.0.1:8080` only.
3. Put a proxy with TLS in front. With Caddy this is the whole configuration:
   `play.example.com { reverse_proxy 127.0.0.1:8080 }`
4. Register, then `docker compose exec app node dist/make-admin.js you@example.com`.
5. Back up daily and try a restore: `docker compose exec -T database pg_dump -U wanger -Fc wanger > wanger.dump`.

**Update:** take a backup, pull, `docker compose up --build -d`. Migrations run at start. Rooms are saved on shutdown and
players reconnect by themselves. **Roll back:** start the earlier version; if a migration removed something it needs,
restore the backup too.

## Where to host

Read on 1 January 2027 from the providers' pages through search results. Check the linked page before deciding.

| Service                                                                                   | Runs this as it is?                      | Free level                                                                                                                                                                                                                                                                                     | Fit                                                                                                                                  |
| ----------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Any small server                                                                          | Yes, with Compose                        | –                                                                                                                                                                                                                                                                                              | **Best match.** One machine, always on, predictable cost                                                                             |
| [Render](https://render.com/docs/free)                                                    | Yes, as a Docker service with WebSockets | Sleeps after 15 quiet minutes, about a minute to wake, 750 hours a month. WebSocket messages [count as activity](https://render.com/changelog/free-web-services-now-remain-active-while-receiving-websocket-messages.md). Free PostgreSQL is deleted from use after 30 days and has no backups | Free level for a trial only; a paid instance is a good managed choice                                                                |
| [Railway](https://docs.railway.com/pricing/plans)                                         | Yes, as a Docker service                 | Small monthly credit; the amount differs between their own pages. Hobby is $5 a month including $5 of use                                                                                                                                                                                      | Good managed choice                                                                                                                  |
| [Neon](https://neon.com/docs/introduction/plans.md)                                       | Database only                            | 1 GB per project, 100 compute hours, 5 GB transfer; sleeps after 5 minutes                                                                                                                                                                                                                     | Good with Render's or Railway's app service. The first request after a sleep is slower                                               |
| [Supabase](https://supabase.com/pricing)                                                  | Database only                            | 500 MB, 5 GB egress, paused after a week without use                                                                                                                                                                                                                                           | Works as plain PostgreSQL; its other features are not used                                                                           |
| [Cloudflare Workers and Pages](https://developers.cloudflare.com/workers/platform/limits) | No. This is a long-running Node server   | 100,000 requests a day, 10 ms CPU each                                                                                                                                                                                                                                                         | The web app alone could be served there. Rooms would have to be rewritten as Durable Objects. Useful in front for DNS and protection |

**Recommendation:** a small always-on server with Compose, or Render or Railway on a paid instance with a managed
database. The code uses only PostgreSQL and a container, so moving later is a database dump, a restore and a DNS change.

## Size

Measured with `pnpm test:load` on 4 virtual cores (Xeon 2.1 GHz), clients on the same machine, one server process, rooms of
four playing at a human pace:

| Rooms | Players | Moves/s | Messages out/s | p50    | p95    | p99    | Server CPU      | Memory |
| ----- | ------- | ------- | -------------- | ------ | ------ | ------ | --------------- | ------ |
| 50    | 200     | 34      | 202            | 0.9 ms | 1.4 ms | 2.3 ms | under 10%       | 259 MB |
| 150   | 600     | 97      | 623            | 0.7 ms | 1.1 ms | 1.4 ms | 17% of one core | 259 MB |
| 300   | 1,200   | 189     | 1,218          | 0.6 ms | 1.0 ms | 1.6 ms | 25% of one core | 274 MB |

Times exclude the network. It was one short run with one light game; drawing sends more. `MAX_ROOMS` (2,000) is a guard,
not a measured limit.

## Before opening to the public

- [ ] Legal review of the privacy and terms pages, and `CONTACT_EMAIL` set
- [ ] Email sending tried with the real provider, and Google sign-in with real keys
- [ ] Backups restored once as a test
- [ ] Monitoring on `/readyz` and `/metrics`
- [ ] Someone responsible for reports
