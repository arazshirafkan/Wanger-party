/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AVATARS, CONTENT_KINDS, ERROR_CODES, ROLES, SESSION_STATUSES, CONTENT_STATUSES } from '@wanger/shared';
import { GAMES, type ConfigFields } from '@wanger/game-engine';
import { fieldKeys, optionKeys } from '../components/config-form.tsx';
import { GAME_UI } from '../games/index.ts';
import { FACES } from '../games/memory-cards.tsx';
import { INKS } from '../games/sketch-guess.tsx';
import en from '../i18n/en.ts';
import fa from '../i18n/fa.ts';

type Tree = { [k: string]: unknown };
const leaves = (x: unknown, path = ''): [string, string][] =>
  typeof x === 'string'
    ? [[path, x]]
    : Object.entries(x as Tree).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
const plain = (k: string) => k.replace(/_(one|other)$/, '');
const files = { en: new Map(leaves(en)), fa: new Map(leaves(fa)) };
const keys = { en: new Set([...files.en.keys()].map(plain)), fa: new Set([...files.fa.keys()].map(plain)) };
const params = (s: string) => [...new Set([...s.matchAll(/\{\{(\w+)/g)].map((m) => m[1]!))].sort();
const src = join(import.meta.dirname, '..');
const code = (readdirSync(src, { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f) && !/^(i18n|test)\//.test(f))
  .map((f) => readFileSync(join(src, f), 'utf8'))
  .join('\n');

describe('translations', () => {
  it('have the same keys in both languages', () => {
    expect([...keys.en].filter((k) => !keys.fa.has(k))).toEqual([]);
    expect([...keys.fa].filter((k) => !keys.en.has(k))).toEqual([]);
  });
  it('use the same placeholders', () => {
    const of = (m: Map<string, string>) => {
      const out: Record<string, string[]> = {};
      for (const [k, v] of m) out[plain(k)] = [...new Set([...(out[plain(k)] ?? []), ...params(v)])].sort();
      return out;
    };
    expect(of(files.fa)).toEqual(of(files.en));
  });
  it('have no empty text, and no Latin-only Persian text by accident', () => {
    for (const [, v] of [...files.en, ...files.fa]) expect(v.trim()).not.toBe('');
    const latin = [...files.fa].filter(([, v]) => !/[\u0600-\u06ff]/.test(v)).map(([k]) => k);
    // The second one is only placeholders: "{{rank}} {{suit}}".
    expect(latin.sort()).toEqual(['cards.name', 'room.codePlaceholder']);
  });
  it('exist for every key written in the code', () => {
    const used = [...code.matchAll(/\bt\(\s*'([\w.-]+)'/g)].map((m) => m[1]!);
    expect(used.length).toBeGreaterThan(300);
    expect([...new Set(used)].filter((k) => !keys.en.has(k) && !k.endsWith('.sections'))).toEqual([]);
    const loose = [...code.matchAll(/'((?:[a-z]+)\.[a-zA-Z0-9]+)'/g)].map((m) => m[1]!);
    const spaces = new Set(Object.keys(en));
    const permission = /^(audit|content|flags|health|rooms|reports|users)\./;
    expect(loose.filter((k) => spaces.has(k.split('.')[0]!) && !permission.test(k) && !keys.en.has(k))).toEqual([]);
  });
  it('cover every value the server can send', () => {
    const needed = [
      ...ERROR_CODES.map((c) => `error.${c}`),
      ...AVATARS.map((a) => `avatar.${a}`),
      ...SESSION_STATUSES.map((s) => `status.${s}`),
      ...CONTENT_STATUSES.flatMap((s) => [`admin.content.${s}`, `admin.content.to.${s}`]),
      ...CONTENT_KINDS.map((k) => `admin.packKind.${k}`),
      ...ROLES.map((r) => `admin.roles.${r}`),
      ...FACES.map(([f]) => `face.${f}`),
      ...INKS.map(([c]) => `ink.${c}`),
    ];
    expect(needed.filter((k) => !keys.en.has(k))).toEqual([]);
  });
  it('name every setting and option of every game', () => {
    const missing: string[] = [];
    for (const g of GAMES)
      for (const [key, f] of Object.entries(g.fields as ConfigFields)) {
        if (!fieldKeys(g.id, key).some((k) => keys.en.has(k))) missing.push(`${g.id}.${key}`);
        if (f.kind !== 'choice' && f.kind !== 'multi') continue;
        for (const o of f.options)
          if (!/^\d+$/.test(o) && !optionKeys(g.id, key, o).some((k) => keys.en.has(k)))
            missing.push(`${g.id}.${key}=${o}`);
      }
    expect(missing).toEqual([]);
  });
  it('sit beside a screen for every game', () => {
    expect(Object.keys(GAME_UI).sort()).toEqual(GAMES.map((g) => g.id).sort());
  });
});
