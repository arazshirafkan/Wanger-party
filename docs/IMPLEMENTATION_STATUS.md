# Implementation status

Updated 1 January 2027.

## Areas

| Area                                                                 | State                                                                                     |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Inspection, foundation                                               | Done. The repository was empty                                                            |
| Design system                                                        | Done: tokens, components, light, dark, right to left                                      |
| Accounts                                                             | Done. Google sign-in tested against a stand-in only; email without a real provider        |
| Rooms and realtime                                                   | Done                                                                                      |
| Engine and 19 games                                                  | Done. Every category has a game. Each is played to the end through the browser in tests   |
| Television view, QR invitations, own question packs, installable app | Done                                                                                      |
| Social, party night, tournaments                                     | Done                                                                                      |
| Administration                                                       | Done                                                                                      |
| Hardening                                                            | Done: security tests, accessibility scans, load baseline                                  |
| CI and container                                                     | Done. No automatic deployment, on purpose                                                 |
| Production launch                                                    | **Not done.** Needs the owner's choice of host, domain, email provider and a legal review |

## Test evidence

| Suite                                       | Result                                                                                                                             |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Unit and web                                | 204 passed                                                                                                                         |
| Integration (real PostgreSQL, real sockets) | 65 passed                                                                                                                          |
| Browser                                     | 42 passed: 19 games and a completeness check, 14 main flows and extras, 4 community and admin, 4 accessibility                     |
| Load                                        | 300 rooms, 1,200 players, p95 1.0 ms, no errors ([details](deployment.md#size)). Measured before the latest features, not repeated |
| Dependency audit                            | No known vulnerabilities                                                                                                           |
| Container                                   | Built, migrated, served, survived a restart                                                                                        |

## Partial

- **Player-made content:** personal question packs for rooms you host. They cannot be shared or published.
- **Error tracking:** errors can be posted to any address as JSON. No real service has been connected.
- **Installing on a phone:** the manifest and icons are in place; not tried on a real device.
- **Content:** the new questions and prompts were written and checked by the same author. Have someone else read them.
- **Iranian melodies:** none, see [content-licensing.md](content-licensing.md). Hummed songs are suggested by title.
- **Categories:** text, order and visibility are editable; the 15 ids are fixed.
- **Accessibility:** automatic scans find nothing in the scanned pages and games, and a keyboard test passes. No one has
  tested with a screen reader. Drawing needs a pointer.
- **Browsers:** tested in Chromium only, with phone-sized windows. Not on real phones, Safari or Firefox.
- **Persian:** written with care, not yet read by an outside editor.

## Known limits

- One instance only; a crash can lose the last second of moves.
- The Persian dictionary misses some inflected words. Word Chain has an open mode.
- Most categories have one or two games; the list of ideas is `ROADMAP` in the catalog.

No open bugs are known.

## Next steps

1. Choose where to host and follow [deployment.md](deployment.md).
2. Try email and Google sign-in with real credentials.
3. Play with real people on real phones, including iPhones.
4. Legal review, then a public launch.
5. More content, above all for groups that play every week.
