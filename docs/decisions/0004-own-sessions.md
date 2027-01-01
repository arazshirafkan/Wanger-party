# 4. Our own cookie sessions

Status: accepted

**Context.** Guests must become accounts without losing anything, and sessions must be revocable.

**Decision.** Random session tokens in HttpOnly cookies, hashed in PostgreSQL. Argon2id and the OAuth flow rely on maintained libraries and the Node crypto module. No tokens in the browser's storage.

**Consequences.** No dependence on an identity provider. We carry the responsibility for the sign-in code, so it is covered by integration tests.
