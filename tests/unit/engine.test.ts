import { describe, expect, it } from 'vitest';
import {
  canTransition,
  defaultConfig,
  GameRunner,
  GAMES,
  getGame,
  isTerminal,
  parseConfig,
  Rng,
} from '@wanger/game-engine';
import { SESSION_STATUSES } from '@wanger/shared';
import { codeOf, Table, testContent } from './harness.ts';

describe('lifecycle', () => {
  it('has no way out of a terminal state', () => {
    for (const from of ['COMPLETED', 'CANCELLED', 'EXPIRED'] as const) {
      expect(isTerminal(from)).toBe(true);
      for (const to of SESSION_STATUSES) expect(canTransition(from, to)).toBe(false);
    }
  });
  it('does not allow skipping the start', () => {
    expect(canTransition('CREATED', 'IN_PROGRESS')).toBe(false);
    expect(canTransition('READY', 'IN_PROGRESS')).toBe(false);
    expect(canTransition('READY', 'STARTING')).toBe(true);
  });
});

describe('random number generator', () => {
  it('is deterministic for a seed and uniform enough to be fair', () => {
    const a = new Rng([1, 2, 3, 4]);
    const b = new Rng([1, 2, 3, 4]);
    expect(Array.from({ length: 50 }, () => a.next())).toEqual(Array.from({ length: 50 }, () => b.next()));
    const counts = Array<number>(6).fill(0);
    for (let i = 0; i < 60_000; i++) counts[a.int(6)]!++;
    for (const c of counts) expect(Math.abs(c - 10_000)).toBeLessThan(500);
  });
  it('resumes from saved state', () => {
    const a = new Rng(Rng.seed());
    a.next();
    const b = new Rng(a.state);
    expect(a.next()).toBe(b.next());
  });
});

describe('configuration', () => {
  it('accepts its own defaults for every game', () => {
    for (const g of GAMES) expect(parseConfig(g.fields, defaultConfig(g.fields))).toEqual(defaultConfig(g.fields));
  });
  it('refuses values out of range and drops unknown keys', () => {
    const g = getGame('general-knowledge')!;
    expect(codeOf(() => parseConfig(g.fields, { rounds: 9999 }))).toBe('VALIDATION');
    expect(codeOf(() => parseConfig(g.fields, { rounds: 5.5 }))).toBe('VALIDATION');
    expect(codeOf(() => parseConfig(g.fields, { topics: [] }))).toBe('VALIDATION');
    expect(codeOf(() => parseConfig(g.fields, { format: '__proto__' }))).toBe('VALIDATION');
    expect(parseConfig(g.fields, { hacked: 1, __proto__: { rounds: 3 } })).toEqual(defaultConfig(g.fields));
  });
});

describe('runner', () => {
  it('refuses replayed, stale, foreign and malformed actions without changing state', () => {
    const t = Table.of('rock-paper-scissors', 2);
    t.act('p1', { type: 'throw', hand: 'rock' }, { id: 'same' });
    const before = JSON.stringify(t.runner.serialize());
    expect(codeOf(() => t.act('p2', { type: 'throw', hand: 'rock' }, { id: 'same' }))).toBe('DUPLICATE_ACTION');
    expect(codeOf(() => t.act('p2', { type: 'throw', hand: 'rock' }, { step: 0 }))).toBe('STALE_ACTION');
    expect(codeOf(() => t.act('p1', { type: 'throw', hand: 'paper' }))).toBe('ALREADY_SUBMITTED');
    expect(codeOf(() => t.act('intruder', { type: 'throw', hand: 'rock' }))).toBe('NOT_A_SEAT');
    expect(codeOf(() => t.act('p2', { type: 'throw', hand: 'lizard' }))).toBe('INVALID_ACTION');
    expect(codeOf(() => t.act('p2', { type: 'score', points: 999 }))).toBe('INVALID_ACTION');
    expect(JSON.stringify(t.runner.serialize())).toBe(before);
  });
  it('uses the server clock: an answer after the deadline lands in the next phase', () => {
    const t = Table.of('general-knowledge', 2, { seconds: 10 });
    const step = t.state.step;
    t.now += 10_001;
    expect(codeOf(() => t.act('p1', { type: 'answer', text: t.state.options[0] }, { step }))).toBe('STALE_ACTION');
    expect(t.state.phase).toBe('reveal');
  });
  it('stops the clock while paused', () => {
    const t = Table.of('general-knowledge', 2, { seconds: 20 });
    t.advance(5000);
    t.runner.pause(t.now);
    t.advance(600_000);
    expect(t.state.phase).toBe('question');
    expect(codeOf(() => t.act('p1', { type: 'answer', text: 'x' }))).toBe('GAME_PAUSED');
    t.runner.resume(t.now);
    expect(t.snap().deadline! - t.now).toBe(15_000);
    t.advance(15_000);
    expect(t.state.phase).toBe('reveal');
  });
  it('can pause during the countdown', () => {
    const g = getGame('rock-paper-scissors')!;
    const players = ['a', 'b'].map((id) => ({ id, name: id, team: null }));
    const r = GameRunner.create({
      sessionId: 's',
      game: g,
      players,
      locale: 'en',
      config: {},
      content: testContent,
      now: 0,
    });
    r.pause(1000);
    expect(r.tick(99_999)).toBeNull();
    r.resume(100_000);
    r.tick(102_000);
    expect(r.status).toBe('IN_PROGRESS');
    expect(r.nextWake).toBe(112_000);
  });
  it('continues identically after being saved and restored', () => {
    const t = Table.of('general-knowledge', 2);
    const copy = GameRunner.restore(JSON.parse(JSON.stringify(t.runner.serialize())), t.game, testContent);
    for (const r of [t.runner, copy]) {
      for (let i = 1; i <= 4; i++) r.tick(t.now + i * 40_000);
    }
    const strip = (r: GameRunner) => JSON.stringify(r.serialize());
    expect(strip(copy)).toBe(strip(t.runner));
  });
  it('blocks abusive text in actions', () => {
    const t = Table.of('truth-or-lie', 3);
    expect(codeOf(() => t.act('p1', { type: 'write', truths: ['I like tea', 'you are a b1tch'], lie: 'I fly' }))).toBe(
      'TEXT_BLOCKED',
    );
  });
  it('enforces player limits', () => {
    expect(codeOf(() => Table.of('mafia', 3))).toBe('NOT_ENOUGH_PLAYERS');
    expect(codeOf(() => Table.of('memory-cards', 9))).toBe('TOO_MANY_PLAYERS');
  });
});
