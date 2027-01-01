# Games

All 15 can be played online, on one shared device, or mixed.

| Game                       | Category         | Players | Kind                    | Age |
| -------------------------- | ---------------- | ------- | ----------------------- | --- |
| Name, Place, Animal, Thing | Word games       | 2–12    | Everyone for themselves | 6   |
| Word Chain                 | Word games       | 2–10    | Everyone for themselves | 6   |
| Mafia                      | Social deduction | 4–20    | Two hidden sides        | 10  |
| General Knowledge          | Trivia           | 1–20    | Everyone for themselves | 6   |
| Twenty Questions           | Guessing         | 2–12    | Everyone for themselves | 6   |
| Who Am I                   | Guessing         | 2–12    | Everyone for themselves | 6   |
| Charades                   | Acting           | 4–20    | Teams                   | 6   |
| Sketch & Guess             | Drawing          | 2–12    | Teams optional          | 6   |
| Guess the Song             | Music            | 2–16    | Everyone for themselves | 6   |
| Memory Cards               | Memory           | 1–8     | Everyone for themselves | 4   |
| Would You Rather           | Social           | 2–20    | Everyone for themselves | 6   |
| Truth or Lie               | Social           | 3–12    | Everyone for themselves | 10  |
| Rock Paper Scissors        | Reaction         | 2–10    | Everyone for themselves | 4   |
| Five Second Challenge      | Reaction         | 2–12    | Everyone for themselves | 6   |
| Mystery Mission            | Co-operative     | 2–10    | Together                | 8   |

Rules for players are in the app, in both languages, and come from `packages/game-content/src/catalog.ts`.

## What stays hidden

| Game                    | Kept on the server until it may be known                                 |
| ----------------------- | ------------------------------------------------------------------------ |
| Mafia                   | Roles, night choices, who has not acted                                  |
| Trivia, songs, missions | Answers; what others chose until the reveal                              |
| Who Am I                | Your own character. Others see it                                        |
| Charades, Sketch        | The word, except for the performer (and rival teams in Charades, if set) |
| Twenty Questions        | The secret, except for its holder                                        |
| Truth or Lie            | Which statement is the lie                                               |
| Memory                  | Faces of cards that are down                                             |
| Rock Paper Scissors     | Hands until everyone has chosen                                          |

## Content

Per language: 74–75 trivia questions, 64–67 things to act, 44 things to draw, 44 secrets, 46 characters, 32 dilemmas and
40 five-second prompts. That is enough for several evenings, not for months; administrators can add packs in the app.
English words are checked against a list of about 274,000, Persian words against a spelling dictionary of about 104,000.
The Persian dictionary rejects some valid inflected forms, so Word Chain also has an open mode without one.
