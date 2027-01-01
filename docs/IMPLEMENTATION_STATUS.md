# Implementation status

Updated 1 January 2027.

## Areas

| Area                             | State                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| Inspection, foundation           | Done. The repository was empty                                                            |
| Design system                    | Done: tokens, components, light, dark, right to left                                      |
| Accounts                         | Done. Google sign-in tested against a stand-in only; email without a real provider        |
| Rooms and realtime               | Done                                                                                      |
| Engine and 15 games              | Done. Each is played to the end through the browser in tests                              |
| Social, party night, tournaments | Done                                                                                      |
| Administration                   | Done                                                                                      |
| Hardening                        | Done: security tests, accessibility scans, load baseline                                  |
| CI and container                 | Done. No automatic deployment, on purpose                                                 |
| Production launch                | **Not done.** Needs the owner's choice of host, domain, email provider and a legal review |

## Test evidence

| Suite                                       | Result                                                                                             |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Unit and web                                | 149 passed                                                                                         |
| Integration (real PostgreSQL, real sockets) | 51 passed                                                                                          |
| Browser                                     | 33 passed: 15 games and a completeness check, 9 main flows, 4 community and admin, 4 accessibility |
| Load                                        | 300 rooms, 1,200 players, p95 1.0 ms, no errors ([details](deployment.md#size))                    |
| Dependency audit                            | No known vulnerabilities                                                                           |
| Container                                   | Built, migrated, served, survived a restart                                                        |

## Partial

- **Player-made content:** custom questions or categories inside a room's settings, in the games that have them. No
  personal library of packs.
- **Categories:** text, order and visibility are editable; the 15 ids are fixed.
- **Accessibility:** automatic scans find nothing in the scanned pages and games, and a keyboard test passes. No one has
  tested with a screen reader. Drawing needs a pointer.
- **Browsers:** tested in Chromium only, with phone-sized windows. Not on real phones, Safari or Firefox.
- **Persian:** written with care, not yet read by an outside editor.

## Known limits

- One instance only; a crash can lose the last second of moves.
- The Persian dictionary misses some inflected words. Word Chain has an open mode.
- Four categories have no games yet and say so.

No open bugs are known.

## Next steps

1. Choose where to host and follow [deployment.md](deployment.md).
2. Try email and Google sign-in with real credentials.
3. Play with real people on real phones, including iPhones.
4. Legal review, then a public launch.
5. First new games for the four empty categories.
