import { describe, expect, it } from 'vitest';
import {
  answersMatch,
  cleanText,
  containsBlockedText,
  displayNameSchema,
  firstLetter,
  hasPermission,
  lastLetter,
  normalizeAnswer,
  roomCodeSchema,
} from '@wanger/shared';
import { isDictionaryWord } from '@wanger/game-content';

describe('text normalization', () => {
  it('treats Arabic and Persian letter forms as equal', () => {
    expect(normalizeAnswer('كتاب علي')).toBe(normalizeAnswer('کتاب علی'));
    expect(normalizeAnswer('آتش‌فشان')).toBe(normalizeAnswer('آتش فشان'));
    expect(firstLetter('آب')).toBe('ا');
    expect(lastLetter('خانه')).toBe('ه');
    expect(normalizeAnswer('۱۲۳')).toBe('123');
  });
  it('ignores articles, case and accents in English', () => {
    expect(normalizeAnswer('The Élan')).toBe('elan');
  });
  it('forgives small typos in long words only, and never in numbers', () => {
    expect(answersMatch('elefant', ['Elephant'])).toBe(false);
    expect(answersMatch('elephnt', ['Elephant'])).toBe(true);
    expect(answersMatch('bat', ['cat'])).toBe(false);
    expect(answersMatch('1979', ['1989'])).toBe(false);
    expect(answersMatch('', ['cat'])).toBe(false);
  });
});
describe('dictionaries', () => {
  it('knows common words in both languages', () => {
    for (const w of ['apple', 'tiger', 'RIVER']) expect(isDictionaryWord(w, 'en')).toBe(true);
    for (const w of ['کتاب', 'گربه', 'سیب', 'خانه']) expect(isDictionaryWord(w, 'fa')).toBe(true);
    expect(isDictionaryWord('qzxv', 'en')).toBe(false);
    expect(isDictionaryWord('سشصض', 'fa')).toBe(false);
    expect(isDictionaryWord('apple', 'fa')).toBe(false);
    expect(isDictionaryWord('two words', 'en')).toBe(false);
  });
});
describe('moderation and input', () => {
  it('blocks slurs and simple evasions but not innocent words', () => {
    expect(containsBlockedText('you SH1T')).toBe(true);
    expect(containsBlockedText('Scunthorpe classic assessment')).toBe(false);
    expect(containsBlockedText('هیچ کس نیامد')).toBe(false);
    expect(containsBlockedText('جنده')).toBe(true);
  });
  it('strips control and bidi override characters from names', () => {
    expect(cleanText('a\u202Eb\u0000c')).toBe('a b c');
    expect(displayNameSchema.safeParse('\u202E\u0000').success).toBe(false);
  });
  it('accepts only well-formed room codes', () => {
    expect(roomCodeSchema.parse(' abcd23 ')).toBe('ABCD23');
    expect(roomCodeSchema.safeParse('ABCDO1').success).toBe(false);
  });
  it('keeps ordinary users out of every admin permission', () => {
    expect(hasPermission('user', 'content.read')).toBe(false);
    expect(hasPermission('moderator', 'users.role')).toBe(false);
    expect(hasPermission('admin', 'users.role')).toBe(true);
  });
});
