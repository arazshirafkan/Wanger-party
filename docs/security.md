# Security

No outside party has audited this. What follows is implemented, and the points marked ✓ have automated tests.

**Accounts**

- Passwords: Argon2id (19 MiB, 2 passes) through a maintained library. At least 10 characters. ✓
- Sessions: random tokens, stored hashed, in HttpOnly, SameSite cookies (Secure on https). They can be listed and ended; a
  password change ends the others. ✓
- Email and reset tokens are stored hashed, expire, and work once. Forgotten-password answers do not reveal accounts. ✓
- Google sign-in uses state and PKCE. ✓ Tested against a local stand-in, **not yet against Google**.

**Games**

- The server holds the state. Scores, roles and answers from a client are never read. ✓
- Snapshots are built per seat; tests search other players' traffic for hidden values. ✓
- A television (`/tv/CODE`) needs only the room code. It receives what every player may see, and can send nothing. ✓
- Question packs can be read and changed only by their owner; not even administrators open them through the admin area. ✓
- Moves are tied to a seat, a unique id and a phase, which stops impersonation, replays and late moves. ✓

**Web**

- Strict Content Security Policy without inline scripts, no framing, `nosniff`, same-origin policies.
- Origin and custom-header check on every change, and Origin check on WebSocket upgrades. ✓
- Input is parsed with Zod; queries are parameterised; React escapes output.
- Rate limits per address on everything, tighter on sign-in, codes, invitations and reports, plus a per-socket budget,
  message size limit and connection cap. ✓

**Administration**

- Permissions are checked on the server for each route (`PERMISSIONS` in `packages/shared`). Others get a plain "not
  found" page. ✓
- The first administrator can only be made from the server. Changes are written to the audit log. ✓

**Deployment**

- The container runs as an ordinary user on a read-only file system without capabilities. Production refuses to start
  without https (except on localhost) or with a short cookie secret.
- CI fails on dependencies with known moderate or worse vulnerabilities.

## Known limits

- Limits are per process and per address, so people behind one address share them, and a large attack needs protection
  in front of the server.
- Bad-word filtering is a list. It will miss things; reporting and moderation are the real tools.
- On a shared device the cover screen relies on people being honest.
- Someone can always tell a friend their role out loud.
- There is no second factor, not even for administrators.

## Privacy

Collected: email and password hash for accounts, chosen name and avatar, game results, device name and last use per
session. Usage counters have no user ids. There are no trackers and no third-party requests. If the operator sets
`ERROR_WEBHOOK_URL`, error messages with the page path, cleaned of addresses and codes, go to that service. People can delete their
account in Settings; past results stay without their name.

The privacy and terms pages describe what the software does. **They have not been reviewed by a lawyer**, and no compliance
with GDPR, COPPA or any other law is claimed. Get that review before a public launch, above all if children are invited.
