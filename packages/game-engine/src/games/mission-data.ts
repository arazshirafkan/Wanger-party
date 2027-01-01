import type { Locale } from '@wanger/shared';
import type { Rng } from '../core/rng.ts';

/**
 * Mission puzzles are generated, not scripted: clues are drawn from a pool of
 * true statements until exactly one answer fits. That makes every play-through
 * different and guarantees each puzzle is solvable without guessing.
 */
type L = Record<Locale, string>;
const n = (v: number, l: Locale) => (l === 'fa' ? v.toLocaleString('fa-IR', { useGrouping: false }) : String(v));

export interface PuzzleOption {
  id: string;
  label: string;
  facts: string[];
}
export interface Puzzle {
  kind: 'code' | 'suspect' | 'place' | 'choice';
  title: string;
  intro: string;
  options: PuzzleOption[];
  clues: string[];
  answer: string;
}
interface Clue<T> {
  text: L;
  fits: (candidate: T) => boolean;
}

/** Picks clues until only `answer` remains, then drops any that turned out redundant. */
function uniqueClues<T>(all: readonly T[], answer: T, pool: Clue<T>[], rng: Rng, minimum: number): Clue<T>[] {
  const chosen: Clue<T>[] = [];
  const spare: Clue<T>[] = [];
  let left = [...all];
  for (const clue of rng.shuffle(pool.filter((c) => c.fits(answer)))) {
    const next = left.filter(clue.fits);
    if (left.length > 1 && next.length < left.length) {
      chosen.push(clue);
      left = next;
    } else spare.push(clue);
  }
  if (left.length !== 1) throw new Error('clue pool cannot isolate the answer');
  const needed = chosen.filter((_, i) => all.filter((x) => chosen.every((o, j) => i === j || o.fits(x))).length > 1);
  const result = all.filter((x) => needed.every((c) => c.fits(x))).length === 1 ? needed : chosen;
  // Extra true statements keep larger groups involved.
  return rng.shuffle([...result, ...spare.slice(0, Math.max(0, minimum - result.length))]);
}

const ORD: L[] = [
  { en: 'first', fa: 'اول' },
  { en: 'second', fa: 'دوم' },
  { en: 'third', fa: 'سوم' },
  { en: 'fourth', fa: 'چهارم' },
];
function codeClues(code: number[]): Clue<number[]>[] {
  const pool: Clue<number[]>[] = [];
  for (let i = 0; i < 4; i++) {
    const odd = code[i]! % 2;
    pool.push({
      text: {
        en: `The ${ORD[i]!.en} digit is ${odd ? 'odd' : 'even'}.`,
        fa: `رقم ${ORD[i]!.fa} ${odd ? 'فرد' : 'زوج'} است.`,
      },
      fits: (c) => c[i]! % 2 === odd,
    });
    for (let j = 0; j < 4; j++) {
      if (i === j) continue;
      const diff = code[i]! - code[j]!;
      if (i < j) {
        const sum = code[i]! + code[j]!;
        pool.push({
          text: {
            en: `The ${ORD[i]!.en} and ${ORD[j]!.en} digits add up to ${sum}.`,
            fa: `جمع رقم ${ORD[i]!.fa} و ${ORD[j]!.fa} می‌شود ${n(sum, 'fa')}.`,
          },
          fits: (c) => c[i]! + c[j]! === sum,
        });
      }
      if (diff > 0) {
        pool.push({
          text: {
            en: `The ${ORD[i]!.en} digit is ${diff} more than the ${ORD[j]!.en}.`,
            fa: `رقم ${ORD[i]!.fa}، ${n(diff, 'fa')} تا از رقم ${ORD[j]!.fa} بیشتر است.`,
          },
          fits: (c) => c[i]! - c[j]! === diff,
        });
      }
    }
  }
  const big = code.indexOf(Math.max(...code));
  pool.push({
    text: { en: `The ${ORD[big]!.en} digit is the largest.`, fa: `بزرگ‌ترین رقم، رقم ${ORD[big]!.fa} است.` },
    fits: (c) => c.indexOf(Math.max(...c)) === big,
  });
  return pool;
}
let codes: number[][] | null = null;
const allCodes = () =>
  (codes ??= Array.from({ length: 9999 }, (_, i) => [...String(i).padStart(4, '0')].map(Number)).filter(
    (c) => !c.includes(0) && new Set(c).size === 4,
  ));

const TRAITS: { key: string; values: { id: string; fact: L; clue: L }[] }[] = [
  {
    key: 'coat',
    values: [
      {
        id: 'red',
        fact: { en: 'red coat', fa: 'کت قرمز' },
        clue: { en: 'A red thread was caught on the door.', fa: 'یک نخ قرمز به در گیر کرده بود.' },
      },
      {
        id: 'blue',
        fact: { en: 'blue coat', fa: 'کت آبی' },
        clue: { en: 'A blue thread was caught on the door.', fa: 'یک نخ آبی به در گیر کرده بود.' },
      },
      {
        id: 'green',
        fact: { en: 'green coat', fa: 'کت سبز' },
        clue: { en: 'A green thread was caught on the door.', fa: 'یک نخ سبز به در گیر کرده بود.' },
      },
    ],
  },
  {
    key: 'hand',
    values: [
      {
        id: 'left',
        fact: { en: 'left-handed', fa: 'چپ‌دست' },
        clue: { en: 'The note was written by a left-handed person.', fa: 'یادداشت را یک آدم چپ‌دست نوشته است.' },
      },
      {
        id: 'right',
        fact: { en: 'right-handed', fa: 'راست‌دست' },
        clue: { en: 'The note was written by a right-handed person.', fa: 'یادداشت را یک آدم راست‌دست نوشته است.' },
      },
    ],
  },
  {
    key: 'glasses',
    values: [
      {
        id: 'yes',
        fact: { en: 'wears glasses', fa: 'عینکی' },
        clue: { en: 'A witness remembers glasses catching the light.', fa: 'یک شاهد برق شیشهٔ عینک را به یاد دارد.' },
      },
      {
        id: 'no',
        fact: { en: 'no glasses', fa: 'بدون عینک' },
        clue: { en: 'A witness is sure the person wore no glasses.', fa: 'یک شاهد مطمئن است که آن آدم عینک نداشت.' },
      },
    ],
  },
  {
    key: 'height',
    values: [
      {
        id: 'tall',
        fact: { en: 'tall', fa: 'قدبلند' },
        clue: {
          en: 'The top shelf was reached without a ladder.',
          fa: 'دست آن آدم بدون نردبان به قفسهٔ بالا رسیده است.',
        },
      },
      {
        id: 'short',
        fact: { en: 'short', fa: 'قدکوتاه' },
        clue: { en: 'A stool had been dragged to the shelf.', fa: 'یک چهارپایه تا پای قفسه کشیده شده بود.' },
      },
    ],
  },
];
type Person = Record<string, string>;

const ROWS: L[] = [
  { en: 'north', fa: 'شمالی' },
  { en: 'middle', fa: 'میانی' },
  { en: 'south', fa: 'جنوبی' },
];
const COLS: L[] = [
  { en: 'west', fa: 'غربی' },
  { en: 'centre', fa: 'مرکزی' },
  { en: 'east', fa: 'شرقی' },
];
const PLACES: L[] = [
  { en: 'Old mill', fa: 'آسیاب قدیمی' },
  { en: 'Fountain', fa: 'فواره' },
  { en: 'Library', fa: 'کتابخانه' },
  { en: 'Bakery', fa: 'نانوایی' },
  { en: 'Clock tower', fa: 'برج ساعت' },
  { en: 'Boat house', fa: 'قایق‌خانه' },
  { en: 'Greenhouse', fa: 'گلخانه' },
  { en: 'Theatre', fa: 'تئاتر' },
  { en: 'Station', fa: 'ایستگاه' },
];

interface Theme {
  id: string;
  title: L;
  intro: L;
  code: { title: L; intro: L };
  suspect: { title: L; intro: L };
  place: { title: L; intro: L };
  choice: { title: L; intro: L };
  names: L[];
  choices: { id: 'bold' | 'careful' | 'kind'; label: L }[];
}
const CHOICES: Theme['choices'] = [
  {
    id: 'bold',
    label: {
      en: 'Set a trap now. It only works if you have made almost no mistakes.',
      fa: 'همین حالا تله بگذارید. فقط وقتی جواب می‌دهد که تقریباً اشتباهی نکرده باشید.',
    },
  },
  {
    id: 'careful',
    label: {
      en: 'Wait for the night watch. Safe, but you need time left.',
      fa: 'منتظر نگهبان شب بمانید. مطمئن است، ولی وقت لازم دارد.',
    },
  },
  {
    id: 'kind',
    label: {
      en: 'Knock and talk it through. It works best if you shared every clue.',
      fa: 'در بزنید و حرف بزنید. وقتی بهترین نتیجه را دارد که همهٔ سرنخ‌ها را به اشتراک گذاشته باشید.',
    },
  },
];
const NAMES_A: L[] = [
  { en: 'Mina', fa: 'مینا' },
  { en: 'Oscar', fa: 'اسکار' },
  { en: 'Darya', fa: 'دریا' },
  { en: 'Felix', fa: 'فلیکس' },
  { en: 'Roya', fa: 'رویا' },
  { en: 'Hugo', fa: 'هوگو' },
  { en: 'Laleh', fa: 'لاله' },
  { en: 'Emil', fa: 'امیل' },
];
export const THEMES: Theme[] = [
  {
    id: 'lantern',
    title: { en: 'The Missing Lantern', fa: 'فانوس گمشده' },
    intro: {
      en: 'The museum’s oldest lantern vanished an hour before the festival. Find it before the doors open.',
      fa: 'قدیمی‌ترین فانوس موزه یک ساعت مانده به جشنواره ناپدید شده. پیش از باز شدن درها پیدایش کنید.',
    },
    code: {
      title: { en: 'The locked display case', fa: 'ویترین قفل‌شده' },
      intro: {
        en: 'The case log is sealed with four different digits, 1 to 9.',
        fa: 'دفتر ویترین با چهار رقم متفاوت از ۱ تا ۹ قفل شده است.',
      },
    },
    suspect: {
      title: { en: 'Who was in the hall?', fa: 'چه کسی در سالن بود؟' },
      intro: {
        en: 'The log shows one extra visitor. Work out who it was.',
        fa: 'دفتر نشان می‌دهد یک نفر اضافه وارد شده. بفهمید چه کسی بوده.',
      },
    },
    place: {
      title: { en: 'Where is the lantern?', fa: 'فانوس کجاست؟' },
      intro: {
        en: 'A torn map shows nine places in town. Only one fits.',
        fa: 'یک نقشهٔ پاره نُه جای شهر را نشان می‌دهد. فقط یکی درست است.',
      },
    },
    choice: {
      title: { en: 'At the door', fa: 'پشت در' },
      intro: {
        en: 'There is a light inside. How do you get the lantern back?',
        fa: 'داخل نوری پیداست. فانوس را چطور پس می‌گیرید؟',
      },
    },
    names: NAMES_A,
    choices: CHOICES,
  },
  {
    id: 'recipe',
    title: { en: 'The Night Train Recipe', fa: 'دستور پخت قطار شب' },
    intro: {
      en: 'A prize-winning recipe disappeared on the night train. The train reaches the city at dawn.',
      fa: 'یک دستور پخت برنده در قطار شب گم شده. قطار سپیده‌دم به شهر می‌رسد.',
    },
    code: {
      title: { en: 'The chef’s suitcase', fa: 'چمدان سرآشپز' },
      intro: {
        en: 'The suitcase lock uses four different digits, 1 to 9.',
        fa: 'قفل چمدان چهار رقم متفاوت از ۱ تا ۹ دارد.',
      },
    },
    suspect: {
      title: { en: 'The passenger in carriage four', fa: 'مسافر واگن چهار' },
      intro: {
        en: 'Someone swapped seats in the dark. Find out who.',
        fa: 'یک نفر در تاریکی جایش را عوض کرده. پیدایش کنید.',
      },
    },
    place: {
      title: { en: 'The hand-over point', fa: 'محل تحویل' },
      intro: {
        en: 'The recipe changes hands somewhere in town. Find the place.',
        fa: 'دستور پخت جایی در شهر دست‌به‌دست می‌شود. آنجا را پیدا کنید.',
      },
    },
    choice: {
      title: { en: 'Last stop', fa: 'ایستگاه آخر' },
      intro: { en: 'You see the envelope. What now?', fa: 'پاکت را می‌بینید. حالا چه؟' },
    },
    names: [...NAMES_A].reverse(),
    choices: CHOICES,
  },
  {
    id: 'lighthouse',
    title: { en: 'The Silent Lighthouse', fa: 'فانوس دریایی خاموش' },
    intro: {
      en: 'The lighthouse has gone dark and boats are on their way home. Get the lamp burning again.',
      fa: 'فانوس دریایی خاموش شده و قایق‌ها در راه خانه‌اند. چراغ را دوباره روشن کنید.',
    },
    code: {
      title: { en: 'The control room', fa: 'اتاق کنترل' },
      intro: { en: 'The door needs four different digits, 1 to 9.', fa: 'در با چهار رقم متفاوت از ۱ تا ۹ باز می‌شود.' },
    },
    suspect: {
      title: { en: 'Who took the spare key?', fa: 'کلید یدکی دست کیست؟' },
      intro: {
        en: 'One of the islanders borrowed the key. Work out who.',
        fa: 'یکی از اهالی جزیره کلید را برداشته. بفهمید چه کسی.',
      },
    },
    place: {
      title: { en: 'The hidden fuse', fa: 'فیوز پنهان' },
      intro: {
        en: 'The spare fuse is stored in one of nine places.',
        fa: 'فیوز یدکی در یکی از این نُه جا نگهداری می‌شود.',
      },
    },
    choice: {
      title: { en: 'One last step', fa: 'قدم آخر' },
      intro: {
        en: 'The fuse is behind a locked shutter and someone is home.',
        fa: 'فیوز پشت یک کرکرهٔ قفل است و کسی در خانه است.',
      },
    },
    names: NAMES_A,
    choices: CHOICES,
  },
];

export function buildMission(themeId: string, clueTarget: number, locale: Locale, rng: Rng) {
  const theme = THEMES.find((t) => t.id === themeId)!;
  const tx = (x: L) => x[locale];

  const code = rng.sample([1, 2, 3, 4, 5, 6, 7, 8, 9], 4);
  const codePuzzle: Puzzle = {
    kind: 'code',
    title: tx(theme.code.title),
    intro: tx(theme.code.intro),
    options: [],
    answer: code.join(''),
    clues: uniqueClues(allCodes(), code, codeClues(code), rng, clueTarget).map((c) => tx(c.text)),
  };

  // Eight people with distinct trait combinations.
  const combos = TRAITS.reduce<Person[]>(
    (acc, t) => acc.flatMap((p) => t.values.map((v) => ({ ...p, [t.key]: v.id }))),
    [{}],
  );
  const people = rng.sample(combos, theme.names.length);
  const culprit = rng.int(people.length);
  const traitPool: Clue<Person>[] = TRAITS.flatMap((t) =>
    t.values.map((v) => ({ text: v.clue, fits: (p: Person) => p[t.key] === v.id })),
  );
  const suspectPuzzle: Puzzle = {
    kind: 'suspect',
    title: tx(theme.suspect.title),
    intro: tx(theme.suspect.intro),
    answer: String(culprit),
    options: people.map((p, i) => ({
      id: String(i),
      label: tx(theme.names[i]!),
      facts: TRAITS.map((t) => tx(t.values.find((v) => v.id === p[t.key])!.fact)),
    })),
    clues: uniqueClues(people, people[culprit]!, traitPool, rng, Math.min(4, clueTarget)).map((c) => tx(c.text)),
  };

  const cells = Array.from({ length: 9 }, (_, i) => i);
  const layout = rng.shuffle(PLACES);
  const spot = rng.int(9);
  const row = (i: number) => Math.floor(i / 3);
  const col = (i: number) => i % 3;
  const placePool: Clue<number>[] = [];
  for (const ref of cells) {
    if (ref === spot) continue;
    const r = layout[ref]!;
    const add = (en: string, fa: string, fits: (c: number) => boolean) => placePool.push({ text: { en, fa }, fits });
    const the = `the ${r.en.toLowerCase()}`;
    add(`It is further north than ${the}.`, `از ${r.fa} شمالی‌تر است.`, (c) => row(c) < row(ref));
    add(`It is further south than ${the}.`, `از ${r.fa} جنوبی‌تر است.`, (c) => row(c) > row(ref));
    add(`It is further east than ${the}.`, `از ${r.fa} شرقی‌تر است.`, (c) => col(c) > col(ref));
    add(`It is further west than ${the}.`, `از ${r.fa} غربی‌تر است.`, (c) => col(c) < col(ref));
    add(`It is not ${the}.`, `${r.fa} نیست.`, (c) => c !== ref);
  }
  const placePuzzle: Puzzle = {
    kind: 'place',
    title: tx(theme.place.title),
    intro: tx(theme.place.intro),
    answer: String(spot),
    options: cells.map((i) => ({
      id: String(i),
      label: tx(layout[i]!),
      facts: [tx(ROWS[row(i)]!), tx(COLS[col(i)]!)],
    })),
    clues: uniqueClues(cells, spot, placePool, rng, clueTarget).map((c) => tx(c.text)),
  };

  const choicePuzzle: Puzzle = {
    kind: 'choice',
    title: tx(theme.choice.title),
    intro: tx(theme.choice.intro),
    clues: [],
    answer: '',
    options: theme.choices.map((c) => ({ id: c.id, label: tx(c.label), facts: [] })),
  };
  return {
    title: tx(theme.title),
    intro: tx(theme.intro),
    stages: [codePuzzle, suspectPuzzle, placePuzzle, choicePuzzle],
  };
}
