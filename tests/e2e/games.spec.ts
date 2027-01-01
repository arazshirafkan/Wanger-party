/** Plays every game from the lobby to the results through the real interface, one browser per player. */
import { errors, type Locator, type Page } from '@playwright/test';
import { GAMES } from '@wanger/game-engine';
import { button, expect, result, start, table, test } from './helpers.ts';

/** One look at a player's screen. Does at most one thing and says whether it did. */
type Turn = (page: Page, all: Page[]) => Promise<boolean>;
const NAMES = ['Ada', 'Bo', 'Cyrus', 'Dina'];

async function press(l: Locator): Promise<boolean> {
  const first = l.first();
  if (!(await first.isVisible())) return false;
  // The round may move on between looking and clicking, exactly as for a person.
  // A disabled or vanished button is then simply not pressed.
  return first.click({ timeout: 800 }).then(
    () => true,
    () => false,
  );
}
const tap = (page: Page, name: string | RegExp) => press(button(page, name));
const main = (page: Page) => page.locator('#main');
const write = (l: Locator, text: string) =>
  l.fill(text, { timeout: 800 }).then(
    () => true,
    () => false,
  );

const plans: Record<string, { players: number; config: Record<string, unknown>; turn: Turn }> = {
  'name-place-animal-thing': {
    players: 2,
    config: { rounds: 1, categories: ['name', 'city'] },
    turn: async (page) => {
      const finish = button(page, /^(I am finished|Finish with blanks)$/);
      if (await finish.isVisible()) {
        const letter = (await page.getByTestId('letter').innerText()).trim();
        for (const box of await main(page).getByRole('textbox').all()) await write(box, `${letter}almond`);
        return tap(page, 'I am finished');
      }
      return (await tap(page, 'Answers checked')) || tap(page, 'Next');
    },
  },
  mafia: {
    players: 4,
    config: { mafiaCount: '1' },
    turn: async (page) => {
      if ((await tap(page, 'I know my role')) || (await tap(page, 'Go to sleep'))) return true;
      if (await tap(page, /^Ready to vote/)) return true;
      const confirm = button(page, /^(Confirm|Cast vote)$/);
      if (await confirm.isVisible()) {
        await press(main(page).locator('li button[aria-pressed=false]'));
        return press(confirm);
      }
      return tap(page, 'Next');
    },
  },
  charades: {
    players: 4,
    config: { turnsPerTeam: 1, seconds: 30 },
    turn: async (page) =>
      (await tap(page, 'Show my first card')) || (await tap(page, '✓ They got it')) || tap(page, 'Next'),
  },
  'twenty-questions': {
    players: 2,
    config: { rounds: 1 },
    turn: async (page) => {
      if (await page.getByText('Is this close enough').isVisible()) return tap(page, 'Yes');
      if (await tap(page, 'Sometimes')) return true;
      const pick = main(page).locator('section', { hasText: 'Pick your secret' }).getByRole('button');
      if (await press(pick)) return true;
      if (await page.getByText('Questions so far').isVisible()) {
        const guess = page.getByLabel('Or guess what it is');
        return (await guess.isVisible()) && (await write(guess, 'a very wild guess')) && tap(page, 'Guess');
      }
      const ask = page.getByLabel('A yes or no question');
      return (await ask.isVisible()) ? (await write(ask, 'Is it alive?')) && tap(page, 'Ask') : tap(page, 'Next');
    },
  },
  'general-knowledge': {
    players: 2,
    config: { rounds: 3 },
    turn: async (page) => (await press(main(page).locator('button[aria-pressed=false]:enabled'))) || tap(page, 'Next'),
  },
  'word-chain': {
    players: 2,
    config: { dictionary: 'open', maxWords: 10 },
    turn: async (page) => {
      const box = page.getByLabel('Your word');
      if (!(await box.isVisible())) return false;
      const letter = (
        await main(page)
          .getByLabel(/^Next word starts with/)
          .innerText()
      ).trim();
      const unique = Math.random()
        .toString(36)
        .replace(/[^a-z]/g, '')
        .slice(0, 6);
      return (await write(box, `${letter}${unique}e`)) && tap(page, 'Send');
    },
  },
  'guess-the-song': {
    players: 2,
    config: { rounds: 2 },
    turn: async (page) => {
      if (await tap(page, 'Play the melody')) await expect(button(page, 'Stop the melody')).toBeVisible();
      return (await press(main(page).locator('button[aria-pressed=false]:enabled'))) || tap(page, 'Next');
    },
  },
  'sketch-guess': {
    players: 2,
    config: { turnsPerPlayer: 1 },
    turn: async (page, all) => {
      const word = page.getByTestId('word');
      if (await press(main(page).locator('section:has-text("Pick something") ~ div button'))) return true;
      const canvas = page.getByLabel(/^Your canvas/);
      if ((await canvas.isVisible()) && !(await canvas.locator('path').count())) {
        const b = (await canvas.boundingBox())!;
        await page.mouse.move(b.x + 60, b.y + 60);
        await page.mouse.down();
        await page.mouse.move(b.x + 220, b.y + 200, { steps: 12 });
        await page.mouse.up();
        const other = all.find((p) => p !== page)!;
        const d = (p: Page) => p.getByTestId('canvas').locator('path').first().getAttribute('d');
        await expect.poll(async () => (await d(other)) === (await d(page)) && (await d(page))?.length).toBeTruthy();
        return true;
      }
      const guess = page.getByLabel('Your guess');
      if (await guess.isVisible()) {
        expect(await word.count(), 'the word is hidden from guessers').toBe(0);
        if (!(await page.getByTestId('canvas').locator('path').count())) return false;
        const drawer = all.find((p) => p !== page)!;
        const answer = await drawer
          .getByTestId('word')
          .innerText({ timeout: 800 })
          .catch(() => '');
        return answer !== '' && (await write(guess, answer)) && tap(page, 'Guess');
      }
      return tap(page, 'Next');
    },
  },
  'who-am-i': {
    players: 2,
    config: {},
    turn: async (page, all) => {
      if (await tap(page, 'Maybe')) return true;
      const box = page.getByLabel('I think I am…');
      if (!(await box.isVisible())) return false;
      if (!(await page.getByText('Questions so far').isVisible()))
        return (await write(page.getByLabel('A yes or no question'), 'Am I famous?')) && tap(page, 'Ask');
      const name = NAMES[all.indexOf(page)]!;
      const card = (p: Page) => main(p).locator('li', { hasText: name }).first().locator('span').first();
      expect(await card(page).innerText(), 'own character is hidden').toBe('?');
      const other = all.find((p) => p !== page)!;
      return (await write(box, await card(other).innerText())) && tap(page, 'Guess');
    },
  },
  'would-you-rather': {
    players: 2,
    config: { rounds: 3 },
    turn: async (page) => (await press(main(page).locator('button[aria-pressed=false]:enabled'))) || tap(page, 'Next'),
  },
  'memory-cards': {
    players: 2,
    config: { size: 'small', rounds: 1 },
    turn: async (page) => {
      const seen = ((page as Page & { seen?: Map<string, string> }).seen ??= new Map());
      const cards = await main(page)
        .locator('[data-card]')
        .evaluateAll((els) =>
          els.map((e) => ({
            id: e.getAttribute('data-card')!,
            on: !(e as HTMLButtonElement).disabled,
            label: e.ariaLabel!,
          })),
        );
      for (const c of cards) if (!c.label.includes('face down')) seen.set(c.id, c.label.split(', ')[1]!);
      const closed = cards.filter((c) => c.on);
      if (!closed.length) return tap(page, 'Next');
      // Remembers what it has seen, like a good player.
      const known = closed.filter((c) => seen.has(c.id));
      const pair = known.find((c) => cards.some((d) => d.id !== c.id && seen.get(d.id) === seen.get(c.id)));
      const target = pair ?? closed.find((c) => !seen.has(c.id)) ?? closed[0]!;
      return press(main(page).locator(`[data-card="${target.id}"]`));
    },
  },
  'rock-paper-scissors': {
    players: 2,
    config: { bestOf: '1' },
    turn: async (page, all) => tap(page, all[0] === page ? 'Rock' : 'Paper'),
  },
  'truth-or-lie': {
    players: 3,
    config: { rounds: 1 },
    turn: async (page) => {
      const first = page.getByLabel('First truth');
      if (await first.isVisible()) {
        await write(first, 'I have a cat');
        await write(page.getByLabel('Second truth'), 'I can swim');
        await write(page.getByLabel('The lie'), 'I have been to the moon');
        return tap(page, 'Send');
      }
      return (await press(main(page).locator('button[aria-pressed=false]:enabled'))) || tap(page, 'Next');
    },
  },
  'five-second-challenge': {
    players: 2,
    config: { turnsPerPlayer: 1 },
    turn: async (page) =>
      (await tap(page, 'Show the question')) ||
      (await tap(page, 'I said three')) ||
      (await tap(page, '✓ Yes')) ||
      tap(page, 'Next'),
  },
  'mystery-mission': {
    players: 2,
    config: { hints: 5, penaltySeconds: 0 },
    turn: async (page) => {
      if (await tap(page, 'Begin the mission')) return true;
      if (await tap(page, 'Put on the board')) return true;
      const code = page.getByLabel('Four-digit code');
      if (await code.isVisible()) {
        const digits = (await page.getByLabel('Digits you know').innerText()).replace(/\s/g, '');
        if (digits.includes('•')) return tap(page, /^Use a hint/);
        return (await write(code, digits)) && tap(page, 'Choose');
      }
      // Wrong answers are ruled out for everybody, so the first one left converges.
      return press(main(page).locator('button[aria-pressed=false]:enabled'));
    },
  },
  'code-breaking': {
    players: 2,
    config: { rounds: 1, digits: '3', symbols: 5, attempts: 5 },
    turn: async (page) => {
      // Any three different digits will do. The marks are checked in the engine tests.
      const tryIt = button(page, 'Try the lock');
      if (!(await tryIt.isVisible())) return tap(page, 'Next');
      if (await tryIt.isEnabled()) return press(tryIt);
      return press(main(page).locator('button[aria-label^="Digit"]:enabled'));
    },
  },
  'dots-and-boxes': {
    players: 2,
    config: { grid: '3' },
    turn: async (page) => press(main(page).locator('button[data-line]:enabled')),
  },
  'haft-khabis': {
    players: 3,
    config: { handSize: 5 },
    turn: async (page) => {
      const dialog = page.getByRole('dialog');
      if (await dialog.isVisible()) {
        if (await press(dialog.getByRole('button', { name: 'hearts', exact: true }))) return true;
        await press(dialog.locator('button[aria-pressed]'));
        return press(dialog.getByRole('button', { name: /Ada|Bo|Cyrus/ }));
      }
      return (
        (await press(main(page).locator('button[data-card]:enabled'))) ||
        (await tap(page, /^(Take|Keep)/)) ||
        tap(page, 'Next')
      );
    },
  },
  'chain-story': {
    players: 2,
    config: { lines: 3 },
    turn: async (page) => {
      const box = page.getByLabel('What happens next?');
      if (await box.isVisible()) return (await write(box, 'Then it began to rain.')) && tap(page, 'Pass it on');
      return (await press(main(page).locator('ol button:enabled'))) || tap(page, 'Next');
    },
  },
};

test('covers every published game', () => {
  expect(Object.keys(plans).sort()).toEqual(GAMES.map((g) => g.id).sort());
});

for (const [id, plan] of Object.entries(plans))
  test(`plays ${id} to the end`, async ({ device }) => {
    const { code, pages } = await table(device, id, NAMES.slice(0, plan.players), plan.config);
    // A television watches every game. It has no account and nothing to press.
    const tv = await device();
    await tv.goto(`/tv/${code}`);
    await expect(tv.getByTestId('room-code')).toHaveText(code);
    // The melody is the exception: the television is the best loudspeaker in the room.
    const controls = tv
      .locator('main')
      .locator('button:enabled:not([aria-label*=melody]), input:enabled, textarea:enabled, select:enabled');
    await start(pages);
    // Something that vanishes while a player looks at it is not waited for long, and only costs them
    // that look. A game that is really stuck still fails through the idle limit below.
    for (const p of pages) p.context().setDefaultTimeout(2000);
    const look = (p: Page) =>
      plan.turn(p, pages).catch((e: unknown) => {
        if (e instanceof errors.TimeoutError) return false;
        throw e;
      });
    let idle = Date.now();
    while (!(await result(pages[0]!).isVisible())) {
      let acted = false;
      for (const p of pages) acted = (await look(p)) || acted;
      if (acted) idle = Date.now();
      else await pages[0]!.waitForTimeout(60);
      if (!(await result(pages[0]!).isVisible()))
        expect(await controls.allInnerTexts(), 'controls on the television').toEqual([]);
      expect(Date.now() - idle, 'nobody could do anything').toBeLessThan(40_000);
    }
    for (const p of pages) p.context().setDefaultTimeout(15_000);
    for (const p of pages) {
      await expect(result(p)).toBeVisible();
      await expect(result(p)).not.toHaveText('Game ended');
    }
    await expect(result(tv)).toHaveText(await result(pages[0]!).innerText());
    await expect(pages[0]!.getByRole('list', { name: 'Results' }).getByRole('listitem').first()).toBeVisible();
    await button(pages[0]!, 'Play again').click();
    await Promise.all(pages.map((p) => expect(p.getByText('Get ready', { exact: true })).toBeVisible()));
  });
