# 1. One process, clear modules

Status: accepted

**Context.** A small team, a new product, and features that share accounts and rooms.

**Decision.** One Fastify process serves pages, API and sockets. Shared rules are workspace packages. No Redis, queue or orchestrator.

**Consequences.** One thing to deploy and debug. Parts can be split out later along package lines if a measurement calls for it.
