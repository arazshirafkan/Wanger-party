# Architecture

One Node process serves the web app, the REST API and the WebSocket rooms, with PostgreSQL behind it. It is a modular
monolith: clear modules, one deployment.

```mermaid
flowchart LR
  B[Browser: React] -- REST: accounts, catalog, social --> F[Fastify]
  B <-- WebSocket: rooms --> R[Room manager]
  F --> R
  R -- apply action --> E[Game engine, pure]
  R -- snapshots, results --> D[(PostgreSQL)]
  F --> D
```

## The engine

`packages/game-engine` is a set of pure functions. A game defines `init`, `act`, `timeout`, `leave`, `pending`, `view`.
Time and randomness come in through the context, so the same inputs always give the same game, and bots can play thousands
of moves in tests. Games carry a version.

`view(state, seat)` builds what one seat may see. The full state never leaves the server.

## A move

1. The client sends `{ t: 'act', id, as, step, action }`.
2. The room checks that the connection controls seat `as`, that `id` is new, and that `step` is the phase the player was
   looking at. A late move gets `STALE_ACTION`; a repeated one is not applied twice.
3. The action is parsed by the game's own schema, then the engine applies it or refuses it with a code.
4. Every connection gets a snapshot made for its seats. Drawing sends small events instead of whole snapshots.

Session states: `CREATED → WAITING_FOR_PLAYERS → READY → STARTING → IN_PROGRESS ⇄ PAUSED / ROUND_COMPLETED → COMPLETED`,
or `CANCELLED` / `EXPIRED`.

**Shared screens.** A television is a seat that belongs to nobody (`SCREEN`). It gets the view of someone who holds no
secrets, and tests check this for every game.

## Rooms

A room lives in memory in one process and is written to PostgreSQL at most once a second while it changes, and on shutdown.
After a restart it is loaded again on first use and the game continues.

- A dropped player keeps the seat and receives the current snapshot on return. Clients retry with growing delays.
- A host away for 45 seconds is replaced. An empty room closes after 30 minutes.
- A slow client with more than 1 MB waiting is disconnected and resynchronises.

**Consequence:** run exactly one instance. A hard crash can lose up to the last second of moves. Growing past one process
means routing each room to one owner; see [ADR 3](decisions/0003-rooms-in-memory.md).

## Data

42 tables in `database/src/schema.ts`: accounts and sessions; catalog and content; rooms, sessions, rounds and scores;
friends, blocks, groups; tournaments; reports, moderation, audit; flags and daily counters. Migrations are generated,
committed and applied in order under a lock.

Retention, daily: expired sessions; rooms idle for 2 days with their hidden state; move logs after 30 days; guests after 31
days unseen; audit entries after a year.

## Web

Routes are loaded on demand, and so is each game's screen. Server data is held by TanStack Query, the live room in one small
Zustand store. Words live in `i18n/{en,fa}.ts`; the API returns codes, never sentences. Direction follows the language,
numbers and dates use `Intl`, and layout uses logical properties.

## Watching it

`/healthz` (process up), `/readyz` (database and realtime ready), `/metrics` (Prometheus text, behind `METRICS_TOKEN`),
JSON logs with request ids. Usage is counted per day without user ids.
