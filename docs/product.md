# Product

Wanger Party is for a group that wants to play within a minute: at one table, in one call, or both. It stands alone and
does not depend on any messenger or other product.

**Principles**

- No account to play. A name is enough, and a guest who registers keeps their results.
- A host can always move the evening on: pause, skip, end, remove a player, hand over.
- Nobody is stuck. Every phase has a deadline, a dropped player can return, and a missing host is replaced.
- Nothing pretends. A category without games says so, and disabled features disappear.

**Ways to play**

| Mode        | How it works                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Own devices | Everyone opens the link                                                                                                               |
| One device  | Add players on it. Private moments are covered until the named person confirms                                                        |
| Mixed       | Both at once, in the same room                                                                                                        |
| Party night | Choose time, people and mood; the plan is a sequence of games with one table                                                          |
| Tournament  | Single or double elimination, or everyone against everyone, for players or teams; rooms are made per match and results come from them |
| Television  | `/tv/CODE` shows the lobby, the game and the results on a big screen, without anything secret                                         |

**Categories.** Exactly 15, with fixed ids. A game has one primary category and any number of tags. Administrators can
change a category's text, order and visibility, not its id.

**Question packs.** People with an account can keep up to 20 packs of 200 entries and use them in rooms they host. A pack
is private to its owner; players see its entries only while playing.

**No repeats.** A room remembers which questions, words and songs it has had and prefers new ones until they run out.

**Children.** The host sets the age of the youngest player; questions from packs for older people are then left out. Each
game also shows a minimum age, which informs and is not enforced. Rooms are private unless made public. There is no free chat;
text players write inside games is filtered and can be reported. Strangers cannot send messages, and friend requests can
be turned off. This is careful design, not a legal review: see [security.md](security.md#privacy).

**Not built yet**

- Sharing question packs with other people.
- More games: the list of ideas is `ROADMAP` in `packages/game-content/src/catalog.ts`.
- Voice, video and chat. Groups already have a call open or sit together.
- Push notifications. Invitations appear in the app.
