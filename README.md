# Wanger Party

Party games in the browser, in English and Persian. Open a room, send the link, play. Everyone can use their own
device, or pass one around.

- **19 games**, all playable from lobby to rematch: [docs/games.md](docs/games.md)
- **Rooms** with codes and links, teams, host controls, pause, reconnection and host takeover
- **Party night** (a mixed plan with one running score) and **tournaments**
- **Television view**, QR invitations, your own question packs, installable on a phone
- Guests play at once; accounts add history, achievements, friends and groups
- Full right-to-left Persian, light and dark, keyboard use, reduced motion
- An admin area for content, reports, users, live rooms, features and the audit log

The server decides everything that matters. Clients send intentions and receive only what their player may see.

## Run it

With Docker:

```sh
cp .env.example .env
printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 16)" >> .env
sed -i "s/^COOKIE_SECRET=.*/COOKIE_SECRET=$(openssl rand -hex 32)/" .env
docker compose up --build        # http://localhost:8080
```

For development you need Node 22, pnpm 10 and PostgreSQL 16 or newer with a role `wanger` (password `wanger`) that may
create databases:

```sh
cp .env.example .env
pnpm install
createdb -h localhost -U wanger wanger
pnpm db:migrate && pnpm db:seed
pnpm dev                         # http://localhost:5173
```

Make the first administrator after signing up: `pnpm db:make-admin you@example.com`, or in the container
`docker compose exec app node dist/make-admin.js you@example.com`.

## Check it

| Command                                            | What it does                                        |
| -------------------------------------------------- | --------------------------------------------------- |
| `pnpm format:check && pnpm lint && pnpm typecheck` | Static checks                                       |
| `pnpm test:unit`                                   | Engine, rules, bots playing whole games, web logic  |
| `pnpm test:integration`                            | The API and WebSockets against real PostgreSQL      |
| `pnpm build && pnpm test:e2e`                      | Every game and the main flows in Chromium, plus axe |
| `pnpm build && pnpm test:load`                     | Rooms under load, with latency percentiles          |

Integration, browser and load tests create and drop their own databases named `wanger_test_*` and `wanger_e2e_*`. Point
them elsewhere with `TEST_DATABASE_URL`. Browser tests need `pnpm exec playwright install chromium` once.

## Find your way

```
apps/web           React app
apps/api           Fastify: REST, WebSocket rooms, background upkeep
packages/game-engine   Pure rules for every game. No I/O, no clock, no randomness of its own
packages/game-content  Catalog text, question packs, dictionaries
packages/shared    Types and validation used on both sides
packages/ui        Design system
database           Schema, migrations, seed
tests              unit, integration, e2e, load
```

[Status](docs/IMPLEMENTATION_STATUS.md) · [Product](docs/product.md) · [Architecture](docs/architecture.md) ·
[Games](docs/games.md) · [API](docs/api.md) · [Security](docs/security.md) · [Deployment](docs/deployment.md) ·
[Content licences](docs/content-licensing.md) · [Decisions](docs/decisions/README.md) · [Contributing](CONTRIBUTING.md)
