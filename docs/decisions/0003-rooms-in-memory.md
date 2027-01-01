# 3. Rooms live in memory, with snapshots in PostgreSQL

Status: accepted

**Context.** Moves must be fast and strictly ordered. Rooms last an evening.

**Decision.** Each room is one object in one process. Changes are written at most once a second and on shutdown, and rooms are restored on demand.

**Consequences.** Simple and quick. Only one instance may run, and a crash can lose up to a second. To grow, give each room one owning instance and route by room code, or move rooms to an actor service.
