# Games

All 19 can be played online, on one shared device, or mixed.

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
| Code Breaker               | Logic            | 1–12    | Everyone for themselves | 8   |
| Dots and Boxes             | Strategy, board  | 2–4     | Everyone for themselves | 6   |
| Haft Khabis                | Cards            | 2–8     | Everyone for themselves | 8   |
| Chain Story                | Storytelling     | 2–10    | Everyone for themselves | 8   |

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
| Code Breaker            | The code, and what others tried. How close they came is shown            |
| Haft Khabis             | Hands, the deck, and which card was given away                           |
| Chain Story             | Other sheets while writing; who wrote a line until the votes are in      |

## Content

| Per language                 | English | Persian |
| ---------------------------- | ------- | ------- |
| Trivia questions             | 178     | 334     |
| Things to act                | 112     | 119     |
| Things to draw               | 88      | 88      |
| Secrets for Twenty Questions | 86      | 90      |
| Characters                   | 69      | 73      |
| Dilemmas                     | 70      | 72      |
| Five-second prompts          | 74      | 76      |
| Melodies                     | 32      | 32      |
| First lines for stories      | 30      | 30      |
| Songs suggested for humming  | 38      | 42      |

Missions: 7. Mafia has 8 roles. A room does not repeat an entry until it has used them all. Administrators can add packs
for everybody, and players their own.

Haft Khabis follows common Iranian house rules: 7 draws two (and can be answered with a 7), 8 plays again, ace skips, 10
reverses, 2 gives a card away, jack chooses the suit. Families differ, so two of these can be switched off.

English words are checked against a list of about 274,000, Persian words against a spelling dictionary of about 104,000.
The Persian dictionary rejects some valid inflected forms, so Word Chain also has an open mode without one.
