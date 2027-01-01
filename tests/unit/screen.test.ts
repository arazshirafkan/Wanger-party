import { describe, expect, it } from 'vitest';
import { SCREEN } from '@wanger/game-engine';
import { Table } from './harness.ts';

const shown = (t: Table) => JSON.stringify(t.view(SCREEN));

/** Everybody looks at a shared screen, so it may only show what every player may know. */
describe('a shared screen never shows', () => {
  it('the word being acted out, even when rivals may see it', () => {
    const t = Table.of('charades', 4, { rivalsSeePrompt: true });
    t.act(t.state.actor, { type: 'begin' });
    const rival = t.ids.find((id) => t.view(id).refereePrompt)!;
    expect(rival).toBeDefined();
    expect(shown(t)).not.toContain(t.state.prompt.text);
  });
  it('characters nobody has solved yet', () => {
    const t = Table.of('who-am-i', 3);
    for (const id of t.ids) expect(shown(t)).not.toContain(t.state.characters[id].text);
  });
  it('the keeper’s secret', () => {
    const t = Table.of('twenty-questions', 3, { secretFrom: 'player' });
    t.act(t.state.keeper, { type: 'secret', text: 'teapot', category: 'object' });
    expect(t.view(t.state.keeper).secret).toBe('teapot');
    expect(shown(t)).not.toContain('teapot');
  });
  it('roles, findings or night choices in Mafia', () => {
    const t = Table.of('mafia', 7);
    for (const id of t.ids) t.act(id, { type: 'ack' });
    const find = (role: string) => t.ids.find((id) => t.state.roles[id] === role)!;
    t.act(find('mafia'), { type: 'night', target: find('citizen') });
    t.act(find('detective'), { type: 'night', target: find('mafia') });
    expect(t.view(SCREEN)).toMatchObject({ roles: null, partners: [], partnerChoices: {}, findings: [], blocked: [] });
    expect(t.view(SCREEN).role).toBeUndefined();
  });
  it('the word being drawn or offered', () => {
    const t = Table.of('sketch-guess', 3);
    expect(t.view(SCREEN).options).toEqual([]);
    t.act(t.state.drawer, { type: 'pick', index: 0 });
    expect(t.state.word).toBeTruthy();
    expect(t.view(SCREEN).word).toBeNull();
  });
  it('which statement is the lie', () => {
    const t = Table.of('truth-or-lie', 3);
    for (const id of t.ids) t.act(id, { type: 'write', truths: ['I ski', 'I like tea'], lie: 'I can fly' });
    expect(t.view(SCREEN)).toMatchObject({ lie: null, votes: null, mine: null });
  });
  it('the name of the melody', () => {
    const t = Table.of('guess-the-song', 2, { answerMode: 'typed' });
    expect(t.view(SCREEN).song).toBeNull();
  });
  it('anyone’s answer to a question', () => {
    const t = Table.of('general-knowledge', 3);
    t.act('p1', { type: 'answer', text: t.state.options[0] });
    expect(t.view(SCREEN)).toMatchObject({ mine: null, reveal: null });
  });
});
