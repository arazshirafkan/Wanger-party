import { describe, expect, it } from 'vitest';
import { MELODIES } from '../../packages/game-engine/src/games/melodies.ts';
import { codeOf, Table } from './harness.ts';

const json = (x: unknown) => JSON.stringify(x);

describe('name, place, animal, thing', () => {
  const cfg = { categories: ['city', 'animal'], rounds: 1, uniquePoints: 10, duplicatePoints: 5 };
  it('scores unique, duplicate, wrong-letter and rejected answers', () => {
    const t = Table.of('name-place-animal-thing', 3, { ...cfg, letterMode: 'manual' });
    t.act(t.state.picker, { type: 'letter', letter: 'b' });
    t.act('p1', { type: 'submit', answers: { city: 'Berlin', animal: 'Bear' } });
    expect(t.snap().deadline! - t.now).toBe(8000);
    t.act('p2', { type: 'submit', answers: { city: 'berlin ', animal: 'Bxq' } });
    // Answers stay private until everyone is done.
    expect(json(t.view('p3'))).not.toContain('Berlin');
    t.act('p3', { type: 'submit', answers: { city: 'Paris', animal: '' } });
    expect(t.state.phase).toBe('review');
    t.act('p1', { type: 'reject', playerId: 'p2', column: 'animal' });
    expect(t.view('p1').verdicts['p2|animal']).toBe('ok');
    t.act('p3', { type: 'reject', playerId: 'p2', column: 'animal' });
    for (const p of ['p1', 'p2', 'p3']) t.act(p, { type: 'reviewed' });
    expect(t.state.scores).toEqual({ p1: 15, p2: 5, p3: 0 });
  });
  it('matches Persian letters regardless of alef form', () => {
    const t = Table.of(
      'name-place-animal-thing',
      2,
      { ...cfg, letterMode: 'manual', judging: 'auto' },
      { locale: 'fa' },
    );
    t.act(t.state.picker, { type: 'letter', letter: 'ا' });
    t.act('p1', { type: 'submit', answers: { city: 'آبادان', animal: 'اسب' } });
    t.act('p2', { type: 'submit', answers: { city: 'اصفهان', animal: 'گربه' } });
    expect(t.state.scores).toEqual({ p1: 20, p2: 10 });
  });
});

describe('mafia', () => {
  const byRole = (t: Table, role: string) => t.ids.filter((id) => t.state.roles[id] === role);
  const start = (n = 7, cfg = {}) => {
    const t = Table.of('mafia', n, { mafiaCount: '2', ...cfg });
    for (const id of t.ids) t.act(id, { type: 'ack' });
    return t;
  };
  const sleepAll = (t: Table, except: Record<string, string>) => {
    for (const id of [...t.state.order]) t.act(id, { type: 'night', target: except[id] ?? 'skip' });
  };
  it('never reveals other roles to a player', () => {
    const t = start();
    const [m1, m2] = byRole(t, 'mafia') as [string, string];
    const [det] = byRole(t, 'detective') as [string];
    for (const id of t.ids) {
      const v = t.view(id);
      expect(v.role).toBe(t.state.roles[id]);
      expect(v.roles).toBeNull();
      expect(v.partners).toEqual(id === m1 ? [m2] : id === m2 ? [m1] : []);
    }
    const victim = byRole(t, 'citizen')[0]!;
    t.act(m1, { type: 'night', target: victim });
    t.act(det, { type: 'night', target: m1 });
    expect(t.view(m2).partnerChoices).toEqual({ [m1]: victim });
    expect(t.view(det).findings).toEqual([{ target: m1, mafia: true }]);
    for (const id of byRole(t, 'citizen')) {
      const v = t.view(id);
      expect(v.partnerChoices).toEqual({});
      expect(v.findings).toEqual([]);
    }
    // Public fields are identical for everyone and show only who is still to act.
    expect(t.snap(m2).scores).toEqual({});
  });
  it('kills at night unless the doctor saves the target', () => {
    const t = start();
    const [m1, m2] = byRole(t, 'mafia') as [string, string];
    const [doc] = byRole(t, 'doctor') as [string];
    const victim = byRole(t, 'citizen')[0]!;
    sleepAll(t, { [m1]: victim, [m2]: victim, [doc]: victim });
    expect(t.state.order).toContain(victim);
    expect(t.state.log.at(-1).kind).toBe('saved');
    for (const id of t.ids) if (t.state.phase === 'day') t.act(id, { type: 'ready-to-vote' });
    for (const id of t.ids) t.act(id, { type: 'vote', target: 'skip' });
    t.act('p1', { type: 'continue' });
    expect(codeOf(() => t.act(doc, { type: 'night', target: victim }))).toBe('INVALID_TARGET');
    sleepAll(t, { [m1]: victim, [m2]: victim });
    expect(t.state.order).not.toContain(victim);
    expect(codeOf(() => t.act(victim, { type: 'ready-to-vote' }))).toBe('ELIMINATED');
  });
  it('refuses powers a role does not have', () => {
    const t = start();
    const [citizen] = byRole(t, 'citizen') as [string];
    const [m1, m2] = byRole(t, 'mafia') as [string, string];
    expect(codeOf(() => t.act(citizen, { type: 'night', target: m1 }))).toBe('INVALID_TARGET');
    expect(codeOf(() => t.act(m1, { type: 'night', target: m2 }))).toBe('INVALID_TARGET');
  });
  const vote = (t: Table, target: string) => {
    t.runner.skip(t.now);
    for (const id of [...t.state.order]) t.act(id, { type: 'vote', target: id === target ? 'skip' : target });
  };
  it('town wins when the last mafia is voted out', () => {
    const t = start(5, { mafiaCount: '1' });
    const [m] = byRole(t, 'mafia') as [string];
    sleepAll(t, {});
    vote(t, m);
    expect(t.runner.result()).toMatchObject({ outcome: 'town' });
    expect(t.runner.result()!.winners).not.toContain(m);
    expect(t.view('p1').roles).toEqual(t.state.roles);
  });
  it('mafia wins at parity, and a tie eliminates nobody', () => {
    const t = start(4, { mafiaCount: '1' });
    const [m] = byRole(t, 'mafia') as [string];
    const town = t.ids.filter((x) => x !== m);
    sleepAll(t, {});
    t.runner.skip(t.now);
    t.act(town[0]!, { type: 'vote', target: m });
    t.act(town[1]!, { type: 'vote', target: m });
    t.act(town[2]!, { type: 'vote', target: town[0]! });
    t.act(m, { type: 'vote', target: town[0]! });
    expect(t.state.order).toHaveLength(4);
    t.act('p1', { type: 'continue' });
    sleepAll(t, { [m]: town[0]! });
    vote(t, town[1]!);
    expect(t.runner.result()).toMatchObject({ outcome: 'mafia', winners: [m] });
  });
  it('hides the godfather from the detective, and deals one only beside another mafia member', () => {
    const t = start(7, { godfather: true });
    const [boss] = byRole(t, 'godfather') as [string];
    const [other] = byRole(t, 'mafia') as [string];
    const [det] = byRole(t, 'detective') as [string];
    expect(t.view(boss).partners).toEqual([other]);
    expect(t.view(other).partners).toEqual([boss]);
    expect(t.view(boss).mafiaCount).toBe(2);
    expect(codeOf(() => t.act(boss, { type: 'night', target: other }))).toBe('INVALID_TARGET');
    sleepAll(t, { [det]: boss });
    expect(t.view(det).findings).toEqual([{ target: boss, mafia: false }]);
    vote(t, other);
    expect(t.runner.isOver).toBe(false);
    t.runner.skip(t.now);
    sleepAll(t, {});
    vote(t, boss);
    expect(t.runner.result()).toMatchObject({ outcome: 'town' });
    expect(byRole(start(7, { godfather: true, mafiaCount: '1' }), 'godfather')).toEqual([]);
  });
  it('gives the sniper one bullet that must not be wasted on the innocent', () => {
    const t = start(8, { sniper: true });
    const [sniper] = byRole(t, 'sniper') as [string];
    const [m1, m2] = byRole(t, 'mafia') as [string, string];
    const victim = byRole(t, 'citizen')[0]!;
    sleepAll(t, { [sniper]: m1, [m2]: victim });
    expect(t.state.order).not.toContain(m1);
    expect(t.state.order).not.toContain(victim);
    expect(t.view(m2).log.filter((l: { kind: string }) => l.kind === 'killed')).toHaveLength(2);
    expect(t.view(sniper).spent).toBe(true);
    vote(t, 'skip');
    t.runner.skip(t.now);
    expect(codeOf(() => t.act(sniper, { type: 'night', target: m2 }))).toBe('INVALID_TARGET');

    const u = start(8, { sniper: true });
    const shooter = byRole(u, 'sniper')[0]!;
    const innocent = byRole(u, 'citizen')[0]!;
    sleepAll(u, { [shooter]: innocent });
    expect(u.state.order).toContain(innocent);
    expect(u.state.order).not.toContain(shooter);
  });
  it('lets the tough one survive a single attack', () => {
    const t = start(8, { tough: true });
    const [tough] = byRole(t, 'tough') as [string];
    const [m1, m2] = byRole(t, 'mafia') as [string, string];
    sleepAll(t, { [m1]: tough, [m2]: tough });
    expect(t.state.order).toContain(tough);
    // Nobody else learns why.
    expect(t.state.log.at(-1)).toEqual({ day: 1, kind: 'saved' });
    expect(t.view(tough).spent).toBe(true);
    expect(t.view(m1).spent).toBe(false);
    vote(t, 'skip');
    t.runner.skip(t.now);
    sleepAll(t, { [m1]: tough, [m2]: tough });
    expect(t.state.order).not.toContain(tough);
  });
  it('lets the jester win by being voted out', () => {
    const t = start(7, { jester: true });
    const [j] = byRole(t, 'jester') as [string];
    sleepAll(t, {});
    vote(t, j);
    expect(t.runner.result()).toMatchObject({ outcome: 'jester', winners: [j] });
  });
});

describe('charades', () => {
  it('shows the prompt to the actor and rivals but never to teammates', () => {
    const t = Table.of('charades', 4, { turnsPerTeam: 1, passLimit: 1 });
    const { actor, members, team } = t.state;
    expect(t.view(actor).prompt).toBeNull();
    t.act(actor, { type: 'begin' });
    const word = t.state.prompt.text;
    for (const id of t.ids) {
      const text = json(t.view(id));
      if (id !== actor && members[id] === team) expect(text).not.toContain(word);
      else expect(text).toContain(word);
    }
    t.act(actor, { type: 'correct' });
    t.act(actor, { type: 'pass' });
    expect(codeOf(() => t.act(actor, { type: 'pass' }))).toBe('LIMIT_REACHED');
    const other = t.ids.find((id) => id !== actor)!;
    expect(codeOf(() => t.act(other, { type: 'correct' }))).toBe('NOT_YOUR_TURN');
    t.advance(60_000);
    expect(t.state.turn.map((x: { result: string }) => x.result)).toEqual(['correct', 'passed', 'missed']);
    expect(t.state.teamScores[team]).toBe(1);
    t.act('p1', { type: 'toggle', index: 2 }, { host: true });
    expect(t.state.teamScores[team]).toBe(2);
  });
});

describe('twenty questions', () => {
  it('hides the secret, counts questions and rewards an early solve', () => {
    const t = Table.of('twenty-questions', 3, { rounds: 1, questionLimit: 5 });
    const { keeper } = t.state;
    t.act(keeper, { type: 'choose', index: 0 });
    const secret = t.state.secret.text;
    const asker = t.state.asker;
    expect(json(t.view(asker))).not.toContain(json(secret));
    expect(t.view(keeper).secret).toBe(secret);
    t.act(asker, { type: 'ask', text: 'Is it alive?' });
    t.act(keeper, { type: 'reply', reply: 'no' });
    const second = t.state.asker;
    expect(second).not.toBe(asker);
    t.act(second, { type: 'guess', text: 'definitely wrong thing' });
    t.act(keeper, { type: 'judge', correct: false });
    t.act(asker, { type: 'guess', text: secret.toUpperCase() });
    expect(t.state.scores[asker]).toBe(12);
    expect(t.state.scores[second]).toBe(2);
  });
  it('gives the keeper the points when questions run out', () => {
    const t = Table.of('twenty-questions', 2, { rounds: 1, questionLimit: 5 });
    const { keeper } = t.state;
    t.act(keeper, { type: 'choose', index: 0 });
    for (let i = 0; i < 5; i++) {
      t.act(t.state.asker, { type: 'ask', text: `Question ${i}` });
      t.act(keeper, { type: 'reply', reply: 'sometimes' });
    }
    expect(t.state.phase).toBe('reveal');
    expect(t.state.scores[keeper]).toBe(10);
  });
});

describe('general knowledge', () => {
  it('verifies on the server and reveals the answer only afterwards', () => {
    const t = Table.of('general-knowledge', 2, { rounds: 3, speedBonus: true, seconds: 20 });
    const q = t.state.questions[0];
    const v = t.view('p1');
    expect(v.reveal).toBeNull();
    expect(Object.keys(v.question)).toEqual(['text', 'category', 'difficulty']);
    expect(json(v)).not.toContain(json(q.explanation));
    t.act('p1', { type: 'answer', text: q.answers[0] });
    expect(t.view('p2').answered).toEqual(['p1']);
    expect(t.view('p2').mine).toBeNull();
    t.act('p2', { type: 'answer', text: q.options.find((o: string) => o !== q.answers[0]) });
    expect(t.state.scores).toEqual({ p1: 100 + q.difficulty * 25, p2: 0 });
    expect(t.view('p2').reveal.answer).toBe(q.answers[0]);
  });
  it('accepts typed answers with small typos', () => {
    const t = Table.of('general-knowledge', 1, {
      rounds: 3,
      format: 'typed',
      topics: ['geography'],
      difficulty: 'easy',
    });
    t.act('p1', { type: 'answer', text: t.state.questions[0].answers[0].toLowerCase() });
    expect(t.state.scores.p1).toBeGreaterThan(0);
  });
});

describe('word chain', () => {
  const open = (t: Table, letter: string) => {
    // Opening letters are random; rewind to a known one for the rule check.
    const s = t.runner.serialize();
    (s.state as unknown as { letter: string }).letter = letter;
    t.runner = (t.runner.constructor as typeof import('@wanger/game-engine').GameRunner).restore(s, t.game, {
      pick: () => [],
      choose: () => [],
      isWord: (w) => w !== 'tzzz',
    });
    return t;
  };
  it('checks letter, length, repeats and the dictionary', () => {
    const t = open(Table.of('word-chain', 2), 't');
    const [a, b] = t.state.order;
    expect(codeOf(() => t.act(b, { type: 'word', word: 'tent' }))).toBe('NOT_YOUR_TURN');
    expect(codeOf(() => t.act(a, { type: 'word', word: 'apple' }))).toBe('WORD_WRONG_LETTER');
    expect(codeOf(() => t.act(a, { type: 'word', word: 'to' }))).toBe('WORD_TOO_SHORT');
    expect(codeOf(() => t.act(a, { type: 'word', word: 'tzzz' }))).toBe('WORD_UNKNOWN');
    t.act(a, { type: 'word', word: 'Tent' });
    expect(codeOf(() => t.act(b, { type: 'word', word: 'tent' }))).toBe('WORD_USED');
    t.act(b, { type: 'word', word: 'tiger' });
    expect(t.state.letter).toBe('r');
    expect(t.state.scores).toMatchObject({ [a]: 4, [b]: 5 });
  });
  it('takes lives on timeout and ends with the last player', () => {
    const t = Table.of('word-chain', 2, { lives: 1, seconds: 10 });
    const [first, second] = t.state.order;
    t.advance(10_000);
    expect(t.runner.result()!.winners).toEqual([second]);
    expect(t.state.eliminated).toEqual([first]);
  });
  it('lets a majority strike a word when the dictionary is open', () => {
    const t = open(Table.of('word-chain', 3, { dictionary: 'open' }), 't');
    const [a, b, c] = t.state.order;
    t.act(a, { type: 'word', word: 'tzzz' });
    t.act(b, { type: 'challenge' });
    expect(t.state.scores[a]).toBe(4);
    t.act(c, { type: 'challenge' });
    expect(t.state.scores[a]).toBe(0);
    expect(t.state.lives[a]).toBe(1);
  });
  it('avoids letters that start almost no Persian words', async () => {
    const { chainLetter } = await import('../../packages/game-engine/src/games/word-chain.ts');
    expect(chainLetter('گاراژ', 'fa')).toBe('ا');
    expect(chainLetter('کتاب', 'fa')).toBe('ب');
    expect(chainLetter('box', 'en')).toBe('o');
  });
});

describe('guess the song', () => {
  it('sends notes but not the title', () => {
    const t = Table.of('guess-the-song', 2, { answerMode: 'typed' });
    const v = t.view('p1');
    expect(v.melody.notes).toBeTruthy();
    expect(json(v)).not.toContain(json(t.state.song.title));
    expect(json(v)).not.toContain(json(t.state.melodies[0]));
    t.act('p1', { type: 'guess', text: t.state.song.title });
    expect(t.view('p1').iSolved).toBe(true);
    expect(t.view('p2').song).toBeNull();
  });
  it('works without audio files in DJ mode', () => {
    const t = Table.of('guess-the-song', 3, { source: 'dj', rounds: 1 });
    const { dj } = t.state;
    t.act(dj, { type: 'load', title: 'Blue Moon River', artist: 'Us' });
    const [a, b] = t.ids.filter((x) => x !== dj) as [string, string];
    expect(json(t.view(a))).not.toContain('Blue Moon');
    expect(codeOf(() => t.act(dj, { type: 'guess', text: 'Blue Moon River' }))).toBe('NOT_YOUR_TURN');
    t.act(a, { type: 'guess', text: 'blue moon rivr' });
    for (let i = 0; i < 8; i++) t.act(b, { type: 'guess', text: 'no idea' });
    expect(t.state.phase).toBe('reveal');
    expect(t.state.scores).toMatchObject({ [a]: 100, [b]: 0, [dj]: 50 });
  });
});

describe('sketch & guess', () => {
  const begin = (n = 3, cfg = {}) => {
    const t = Table.of('sketch-guess', n, cfg);
    t.act(t.state.drawer, { type: 'pick', index: 0 });
    return t;
  };
  it('streams strokes as increments and keeps the word secret', () => {
    const t = begin();
    const { drawer } = t.state;
    const [a, b] = t.ids.filter((x) => x !== drawer) as [string, string];
    const out = t.act(drawer, { type: 'stroke', id: 's1', color: 0, size: 5, points: [0, 0, 10, 10] });
    expect(out).toMatchObject({ snapshot: false, events: [{ kind: 'stroke' }] });
    t.act(drawer, { type: 'stroke', id: 's1', color: 0, size: 5, points: [20, 20] });
    expect(t.view(a).strokes).toEqual([{ id: 's1', color: 0, size: 5, points: [0, 0, 10, 10, 20, 20] }]);
    expect(codeOf(() => t.act(a, { type: 'stroke', id: 'x', color: 0, size: 5, points: [0, 0] }))).toBe(
      'NOT_YOUR_TURN',
    );
    expect(codeOf(() => t.act(drawer, { type: 'guess', text: t.state.word.text }))).toBe('NOT_YOUR_TURN');
    const word = t.state.word.text;
    expect(json(t.view(a))).not.toContain(json(word));
    t.act(a, { type: 'guess', text: word });
    expect(t.view(a).word).toBe(word);
    expect(json(t.view(b))).not.toContain(json(word));
    t.act(b, { type: 'guess', text: word });
    expect(t.state.phase).toBe('reveal');
    expect(t.state.scores).toMatchObject({ [a]: 100, [b]: 100, [drawer]: 100 });
  });
  it('caps the canvas', () => {
    const t = begin();
    const points = Array.from({ length: 128 }, () => 5);
    let refused: string | null = null;
    for (let i = 0; i < 400 && !refused; i++)
      refused = codeOf(() => t.act(t.state.drawer, { type: 'stroke', id: 'big', color: 0, size: 5, points }));
    expect(refused).toBe('LIMIT_REACHED');
  });
  it('lets only the artist’s team guess in team play', () => {
    const t = begin(4, { teamPlay: true });
    const { drawer, members } = t.state;
    const rival = t.ids.find((x) => members[x] !== members[drawer])!;
    const mate = t.ids.find((x) => x !== drawer && members[x] === members[drawer])!;
    expect(codeOf(() => t.act(rival, { type: 'guess', text: 'x' }))).toBe('NOT_YOUR_TURN');
    t.act(mate, { type: 'guess', text: t.state.word.text });
    expect(t.state.teamScores[members[drawer]]).toBe(100);
  });
});

describe('who am I', () => {
  it('shows a character to everyone except its owner', () => {
    const t = Table.of('who-am-i', 3);
    for (const me of t.ids) {
      const v = t.view(me);
      expect(v.characters[me]).toBeNull();
      expect(json(v)).not.toContain(json(t.state.characters[me].text));
      for (const other of t.ids)
        if (other !== me) expect(v.characters[other].text).toBe(t.state.characters[other].text);
    }
    const me = t.state.current;
    t.act(me, { type: 'ask', text: 'Am I alive?' });
    const [a, b] = t.ids.filter((x) => x !== me) as [string, string];
    expect(codeOf(() => t.act(me, { type: 'reply', reply: 'yes' }))).toBe('NOT_YOUR_TURN');
    t.act(a, { type: 'reply', reply: 'no' });
    t.act(b, { type: 'reply', reply: 'no' });
    expect(t.state.entries.at(-1).reply).toBe('no');
    expect(t.state.current).not.toBe(me);
  });
});

describe('would you rather', () => {
  it('keeps votes secret until the results, and anonymous ones forever', () => {
    const t = Table.of('would-you-rather', 3, {
      voting: 'anonymous',
      customQuestions: ['Tea / Coffee', 'not a question'],
      rounds: 3,
    });
    expect(t.state.questions.some((q: { options: string[] }) => q.options[0] === 'Tea')).toBe(true);
    t.act('p1', { type: 'vote', option: 0 });
    expect(t.view('p2')).toMatchObject({ counts: null, votes: null, voted: ['p1'] });
    t.act('p2', { type: 'vote', option: 0 });
    t.act('p3', { type: 'vote', option: 1 });
    expect(t.view('p2')).toMatchObject({ counts: [2, 1], votes: null });
    expect(t.state.scores).toEqual({ p1: 10, p2: 10, p3: 0 });
  });
});

describe('memory cards', () => {
  const pairOf = (t: Table, i: number) =>
    t.state.deck.findIndex((f: number, j: number) => j !== i && f === t.state.deck[i]);
  it('never sends face-down values, rewards a match with another turn', () => {
    const t = Table.of('memory-cards', 2, { size: 'small' });
    expect(t.view('p1').cards.every((c: { face: unknown }) => c.face === null)).toBe(true);
    const [a, b] = t.state.order;
    t.act(a, { type: 'flip', card: 0 });
    expect(codeOf(() => t.act(a, { type: 'flip', card: 0 }))).toBe('INVALID_TARGET');
    t.act(a, { type: 'flip', card: pairOf(t, 0) });
    expect(t.state.scores[a]).toBe(10);
    expect(t.state.current).toBe(a);
    const first = t.state.deck.findIndex((_: number, i: number) => !t.state.boards.all.matched.includes(i));
    const wrong = t.state.deck.findIndex(
      (f: number, i: number) => f !== t.state.deck[first] && !t.state.boards.all.matched.includes(i),
    );
    t.act(a, { type: 'flip', card: first });
    t.act(a, { type: 'flip', card: wrong });
    expect(t.state.phase).toBe('showing');
    t.advance(1600);
    expect(t.state.current).toBe(b);
  });
  it('gives each racer a private board', () => {
    const t = Table.of('memory-cards', 2, { size: 'small', mode: 'race', progression: false });
    t.act('p1', { type: 'flip', card: 0 });
    expect(t.view('p2').cards[0].face).toBeNull();
    for (const p of t.ids) {
      const seen = new Set<number>(p === 'p1' ? [0] : []);
      for (let i = 0; i < 12; i++) {
        const j = pairOf(t, i);
        if (t.state.boards[p].matched.includes(i)) continue;
        if (!seen.has(i)) t.act(p, { type: 'flip', card: i });
        t.act(p, { type: 'flip', card: j });
      }
    }
    expect(t.state.phase).toBe('round-end');
    expect(t.state.scores.p1).toBe(160);
  });
});

describe('rock paper scissors', () => {
  it('hides choices until all are in and resolves every pairing', () => {
    const t = Table.of('rock-paper-scissors', 3, { bestOf: '1' });
    t.act('p1', { type: 'throw', hand: 'rock' });
    expect(t.view('p2')).toMatchObject({ hands: null, chosen: ['p1'], mine: null });
    expect(json(t.view('p2'))).not.toContain('rock');
    t.act('p2', { type: 'throw', hand: 'scissors' });
    t.advance(10_000);
    // p3 never chose, so both others beat them.
    expect(t.state.scores).toEqual({ p1: 2, p2: 1, p3: 0 });
  });
  it('ends a duel as soon as someone has a majority', () => {
    const t = Table.of('rock-paper-scissors', 2, { bestOf: '5' });
    for (let i = 0; i < 3; i++) {
      t.act('p1', { type: 'throw', hand: 'paper' });
      t.act('p2', { type: 'throw', hand: 'rock' });
      t.advance(4000);
    }
    expect(t.runner.result()!.winners).toEqual(['p1']);
    expect(t.state.round).toBe(3);
  });
});

describe('truth or lie', () => {
  it('reveals the lie only after voting', () => {
    const t = Table.of('truth-or-lie', 3);
    for (const id of t.ids) t.act(id, { type: 'write', truths: [`${id} one`, `${id} two`], lie: `${id} lie` });
    const { subject } = t.state;
    const [a, b] = t.ids.filter((x) => x !== subject) as [string, string];
    expect(t.view(a).lie).toBeNull();
    expect(t.view(a).mine.lie).toBeTypeOf('number');
    expect(codeOf(() => t.act(subject, { type: 'vote', index: 0 }))).toBe('NOT_YOUR_TURN');
    const { lie } = t.state.sets[subject];
    t.act(a, { type: 'vote', index: lie });
    t.act(b, { type: 'vote', index: (lie + 1) % 3 });
    expect(t.view(a).lie).toBe(lie);
    expect(t.state.scores).toMatchObject({ [a]: 20, [b]: 0, [subject]: 10 });
  });
});

describe('five-second challenge', () => {
  it('hides the prompt until the clock starts and needs approval to score', () => {
    const t = Table.of('five-second-challenge', 3, { turnsPerPlayer: 1 });
    const me = t.state.player;
    const [a, b] = t.ids.filter((x) => x !== me) as [string, string];
    for (const id of t.ids) expect(t.view(id).prompt).toBeNull();
    t.act(me, { type: 'begin' });
    expect(t.snap().deadline! - t.now).toBe(5000);
    t.advance(5000);
    expect(t.state.phase).toBe('judging');
    expect(codeOf(() => t.act(me, { type: 'judge', ok: true }))).toBe('NOT_YOUR_TURN');
    t.act(a, { type: 'judge', ok: true });
    t.act(b, { type: 'judge', ok: true });
    expect(t.state.scores[me]).toBe(10);
  });
  it('fails incomplete typed answers automatically', () => {
    const t = Table.of('five-second-challenge', 2, { answerMode: 'typed', seconds: 20 });
    const me = t.state.player;
    t.act(me, { type: 'begin' });
    t.act(me, { type: 'answer', answers: ['one', 'two', ''] });
    t.act(me, { type: 'done' });
    expect(t.state.success).toBe(false);
  });
});

describe('guess the song with a player humming', () => {
  it('suggests songs in the language of the room, to the DJ only', () => {
    const t = Table.of('guess-the-song', 3, { source: 'dj' }, { locale: 'fa' });
    const dj = t.state.dj;
    const { ideas } = t.view(dj);
    expect(ideas).toHaveLength(4);
    expect(ideas[0].title).toMatch(/[\u0600-\u06ff]/);
    for (const id of t.ids) if (id !== dj) expect(t.view(id).ideas).toEqual([]);
    t.act(dj, { type: 'load', ...ideas[0] });
    expect(json(t.view(t.ids.find((id) => id !== dj)!))).not.toContain(ideas[0].title);
  });
  it('has only notes the player can sound', () => {
    for (const m of MELODIES)
      for (const x of m.notes.split(' ')) expect(x, m.id).toMatch(/^(-|[A-G]#?[3-6]):\d(\.\d+)?$/);
  });
});

describe('mystery mission', () => {
  const solve = (t: Table) => {
    const answer = t.state.stages[t.state.round - 1].answer;
    for (const id of t.ids)
      if (t.state.votes[id] !== answer && !t.runner.isOver) {
        const round = t.state.round;
        t.act(id, { type: 'vote', answer });
        if (t.state.round !== round) return;
      }
  };
  it('splits clues, needs a majority and never sends the answer', () => {
    const t = Table.of('mystery-mission', 3, { mission: 'lantern' });
    t.act('p1', { type: 'begin' });
    const all = t.ids.flatMap((id) => t.view(id).myClues);
    expect(all).toHaveLength(t.state.clues.length);
    expect(json(t.view('p1'))).not.toContain(`"${t.state.stages[0].answer}"`);
    const mine = t.view('p2').myClues[0];
    expect(codeOf(() => t.act('p1', { type: 'share', clue: mine.id }))).toBe('INVALID_TARGET');
    t.act('p2', { type: 'share', clue: mine.id });
    expect(t.view('p3').board).toContainEqual({ id: mine.id, text: mine.text, owner: 'p2' });
    t.act('p1', { type: 'vote', answer: t.state.stages[0].answer });
    expect(t.state.round).toBe(1);
    t.act('p3', { type: 'vote', answer: t.state.stages[0].answer });
    expect(t.state.round).toBe(2);
  });
  it('charges time for mistakes and reaches different endings', () => {
    const endings = new Set<string>();
    for (const decision of ['bold', 'careful', 'kind'])
      for (const mistakes of [0, 2]) {
        const t = Table.of('mystery-mission', 2, { mission: 'lantern', penaltySeconds: 30 });
        t.act('p1', { type: 'begin' });
        const before = t.snap().deadline!;
        const wrong = t.state.stages[0].answer === '1234' ? '4321' : '1234';
        for (let i = 0; i < mistakes; i++) for (const id of t.ids) t.act(id, { type: 'vote', answer: wrong });
        expect(before - t.snap().deadline!).toBe(mistakes * 30_000);
        for (let i = 0; i < 3; i++) solve(t);
        for (const id of t.ids) t.act(id, { type: 'vote', answer: decision });
        endings.add(t.runner.result()!.outcome!);
        expect(t.runner.result()).toMatchObject({ cooperative: true, winners: expect.arrayContaining(t.ids) });
      }
    expect(endings.size).toBeGreaterThanOrEqual(3);
  });
  it.each(['lantern', 'recipe', 'lighthouse', 'carpet', 'comet', 'caravan', 'theatre'])(
    'can be solved: %s',
    (mission) => {
      for (const locale of ['en', 'fa'] as const) {
        const t = Table.of('mystery-mission', 3, { mission }, { locale });
        t.act('p1', { type: 'begin' });
        for (let i = 0; i < 3; i++) solve(t);
        expect(t.state.stages[t.state.round - 1].kind).toBe('choice');
        for (const id of t.ids) if (!t.runner.isOver) t.act(id, { type: 'vote', answer: 'kind' });
        expect(t.runner.result()).toMatchObject({ cooperative: true });
      }
    },
  );
  it('is different every time', () => {
    const codes = new Set(
      Array.from(
        { length: 10 },
        (_, i) => Table.of('mystery-mission', 2, { mission: 'lantern' }, { seed: [i, 2, 3, 4] }).state.stages[0].answer,
      ),
    );
    expect(codes.size).toBeGreaterThan(5);
  });
});
