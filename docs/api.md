# API

The browser app is the only client; this may change without notice between versions.

**Every request.** The session is an HttpOnly cookie. Anything but `GET` needs `x-requested-with: wanger` and an allowed
`Origin`. Errors are `{ "error": { "code", "params"? } }` with codes from `packages/shared/src/errors.ts`; the client
translates them.

| Area           | Routes                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Service        | `GET /healthz` `/readyz` `/metrics` `/api/config` `/api/catalog`                                                                                        |
| Auth           | `POST /api/auth/{guest,register,login,logout,verify-email,resend-verification,forgot-password,reset-password}`, `GET /api/auth/google` and `/callback`  |
| Me             | `/api/me` with `/profile` `/preferences` `/password` `/sessions` `/favorites/:gameId` `/history` `/achievements`                                        |
| Rooms          | `POST /api/rooms`, `GET /api/rooms/{mine,public,:code}`, `POST /api/rooms/:code/join`, `PUT /api/rooms/:code/packs`, `/api/invitations`, `/api/reports` |
| Social         | `/api/friends` `/api/blocks` `/api/groups` `/api/recent-players`                                                                                        |
| Own packs      | `/api/packs`, then `/:id` with `/items` and `/items/:item`; only for the owner                                                                          |
| Browser errors | `POST /api/client-errors`, five a minute                                                                                                                |
| Party night    | `POST /api/party-night/plan`                                                                                                                            |
| Tournaments    | `/api/tournaments`, then `/:code` with `/join` `/leave` `/start` and `/matches/:id/{room,schedule,result}`                                              |
| Admin          | `/api/admin/{overview,reports,users,rooms,games,categories,packs,questions,flags,audit,catalog}`                                                        |

## WebSocket

`GET /ws?room=CODE`, for members of the room. With `&screen=1` it is a read-only television that needs only the code and
never receives anything private. Messages are JSON, at most 16 KB, and are defined in
`packages/shared/src/events.ts`.

| From the client                      | Meaning                                        |
| ------------------------------------ | ---------------------------------------------- |
| `{ t: 'cmd', id, cmd }`              | Room command: ready, configure, start, kick, … |
| `{ t: 'act', id, as, step, action }` | Move by seat `as`, seen at phase `step`        |
| `{ t: 'sync' }`, `{ t: 'ping', at }` | Ask for fresh state; measure the clock         |

| From the server                              | Meaning                                    |
| -------------------------------------------- | ------------------------------------------ |
| `{ t: 'ok', id }` / `{ t: 'err', id, code }` | Answer to a command or move                |
| `{ t: 'room', room }`, `{ t: 'game', game }` | Full state for this recipient              |
| `{ t: 'event', event }`                      | Stroke, undo, clear or guess while drawing |
| `{ t: 'closed', reason }`                    | Do not reconnect                           |
