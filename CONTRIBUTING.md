# Contributing

1. Branch from the main line. Keep commits small and say why in the message.
2. Run `pnpm format && pnpm lint && pnpm typecheck && pnpm test` before pushing. CI runs the same, plus browser tests.
3. Every visible string goes in `apps/web/src/i18n/en.ts` **and** `fa.ts`. A test fails when they differ.
4. Change the schema in `database/src/schema.ts`, then `pnpm db:generate`. Never edit a migration that has been released.
5. Use logical CSS (`ms-`, `pe-`, `start-`), never left and right. Do not pass classes that fight a component's own; add a
   variant.
6. Never trust the client with scores, roles, answers or turns, and never put hidden information in a view.

## Adding a game

1. Write the rules in `packages/game-engine/src/games/` with `defineGame`, and register them in `registry.ts`. Use only
   the time and randomness given by the context. `view()` must leave out everything that player may not know.
2. Describe it in both languages in `packages/game-content/src/catalog.ts`, in exactly one of the 15 categories.
3. Add its screen in `apps/web/src/games/` and to `GAME_UI`.
4. Add a bot to `tests/unit/fuzz.ts` and a plan to `tests/e2e/games.spec.ts`. Both suites fail if a registered game is
   missing.

Content must be original, in the public domain, or under a licence listed in
[docs/content-licensing.md](docs/content-licensing.md).
