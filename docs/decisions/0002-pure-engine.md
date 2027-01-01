# 2. Game rules are pure functions on the server

Status: accepted

**Context.** Fifteen games must be fair, testable and resumable, with hidden information.

**Decision.** A game is a set of pure functions over a serialisable state. Time and randomness are passed in. Clients receive a view per seat.

**Consequences.** Bots can play complete games in unit tests, and a saved state can be resumed. Clients wait one round trip for a move, which party games tolerate.
