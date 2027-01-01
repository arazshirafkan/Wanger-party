# 5. Plain WebSockets

Status: accepted

**Context.** Rooms need updates in both directions; every supported browser has WebSockets.

**Decision.** JSON messages validated by shared Zod schemas, full snapshots per recipient, and small events only for drawing.

**Consequences.** No client library, and reconnecting is simply receiving the next snapshot. Snapshots cost more bytes than differences; the load test shows room to spare.
