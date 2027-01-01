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
type Trait = (typeof TRAITS)[number];
/** The same kind of puzzle, about objects instead of people. */
const THING_TRAITS: Trait[] = [
  {
    key: 'colour',
    values: [
      {
        id: 'red',
        fact: { en: 'mostly red', fa: 'بیشتر قرمز' },
        clue: {
          en: 'The notes speak of something red like a pomegranate.',
          fa: 'در یادداشت‌ها از چیزی به سرخی انار گفته شده.',
        },
      },
      {
        id: 'blue',
        fact: { en: 'mostly blue', fa: 'بیشتر آبی' },
        clue: {
          en: 'The notes speak of something blue like the evening.',
          fa: 'در یادداشت‌ها از چیزی به آبی غروب گفته شده.',
        },
      },
      {
        id: 'gold',
        fact: { en: 'mostly gold', fa: 'بیشتر طلایی' },
        clue: {
          en: 'The notes speak of something golden like wheat.',
          fa: 'در یادداشت‌ها از چیزی به طلایی گندم گفته شده.',
        },
      },
    ],
  },
  {
    key: 'size',
    values: [
      {
        id: 'big',
        fact: { en: 'large', fa: 'بزرگ' },
        clue: { en: 'It took two people to carry it.', fa: 'برای بردنش دو نفر لازم بود.' },
      },
      {
        id: 'small',
        fact: { en: 'small', fa: 'کوچک' },
        clue: { en: 'One person carried it under an arm.', fa: 'یک نفر زیر بغلش زده بود.' },
      },
    ],
  },
  {
    key: 'edge',
    values: [
      {
        id: 'round',
        fact: { en: 'round edge', fa: 'لبهٔ گرد' },
        clue: { en: 'A curved line is drawn around it.', fa: 'دورش یک خط خمیده کشیده‌اند.' },
      },
      {
        id: 'straight',
        fact: { en: 'straight edge', fa: 'لبهٔ صاف' },
        clue: { en: 'The sketch of it has only straight lines.', fa: 'طرحش فقط خط صاف دارد.' },
      },
    ],
  },
  {
    key: 'mark',
    values: [
      {
        id: 'repaired',
        fact: { en: 'repaired', fa: 'مرمت‌شده' },
        clue: { en: 'Somebody once paid to have it mended.', fa: 'یک بار پولی برای تعمیرش داده‌اند.' },
      },
      {
        id: 'untouched',
        fact: { en: 'never repaired', fa: 'دست‌نخورده' },
        clue: { en: 'It has never needed mending.', fa: 'هیچ‌وقت تعمیر لازم نداشته.' },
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

const CARAVANSERAI: L[] = [
  { en: 'Well house', fa: 'چاهخانه' },
  { en: 'Stable', fa: 'اصطبل' },
  { en: 'Kitchen', fa: 'مطبخ' },
  { en: 'Storeroom', fa: 'انبار' },
  { en: 'Watchtower', fa: 'برج نگهبانی' },
  { en: 'Courtyard', fa: 'حیاط' },
  { en: 'Main gate', fa: 'دروازهٔ اصلی' },
  { en: 'Bread oven', fa: 'تنور' },
  { en: 'Guest hall', fa: 'تالار مهمان' },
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
  /** The puzzles before the last decision. Default: code, suspect, place. */
  order?: ('code' | 'suspect' | 'place')[];
  /** What tells the eight candidates apart. Default: people. */
  traits?: Trait[];
  places?: L[];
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
  {
    id: 'carpet',
    order: ['suspect', 'place', 'code'],
    title: { en: 'The Carpet with a Secret', fa: 'راز قالی' },
    intro: {
      en: 'A weaver hid the way to a lost workshop in one of her carpets. The auction starts soon.',
      fa: 'بافنده‌ای راه یک کارگاه گمشده را در یکی از قالی‌هایش پنهان کرده. حراج به‌زودی شروع می‌شود.',
    },
    code: {
      title: { en: 'The loom chest', fa: 'صندوق دار قالی' },
      intro: {
        en: 'The chest opens with four different digits, 1 to 9.',
        fa: 'صندوق با چهار رقم متفاوت از ۱ تا ۹ باز می‌شود.',
      },
    },
    suspect: {
      title: { en: 'Which carpet is it?', fa: 'کدام قالی است؟' },
      intro: {
        en: 'Eight carpets hang in the hall. Her notes describe only one of them.',
        fa: 'هشت قالی در تالار آویزان است. یادداشت‌های بافنده فقط به یکی می‌خورد.',
      },
    },
    place: {
      title: { en: 'The workshop on the map', fa: 'کارگاه روی نقشه' },
      intro: {
        en: 'The pattern is a map of the town. One of nine places hides the workshop.',
        fa: 'نقش قالی نقشهٔ شهر است. کارگاه در یکی از این نُه جاست.',
      },
    },
    choice: {
      title: { en: 'A knock at the door', fa: 'کسی در می‌زند' },
      intro: {
        en: 'The auctioneer has followed you to the workshop. What do you do?',
        fa: 'مسئول حراج تا کارگاه دنبالتان آمده. چه می‌کنید؟',
      },
    },
    names: [
      { en: 'Kashan', fa: 'کاشان' },
      { en: 'Tabriz', fa: 'تبریز' },
      { en: 'Kerman', fa: 'کرمان' },
      { en: 'Nain', fa: 'نایین' },
      { en: 'Qom', fa: 'قم' },
      { en: 'Heriz', fa: 'هریس' },
      { en: 'Bijar', fa: 'بیجار' },
      { en: 'Turkmen', fa: 'ترکمن' },
    ],
    choices: [
      {
        id: 'bold',
        label: {
          en: 'Carry the designs out through the back, right now. It only works if you have made almost no mistakes.',
          fa: 'همین حالا نقشه‌ها را از در پشتی ببرید. فقط وقتی جواب می‌دهد که تقریباً اشتباهی نکرده باشید.',
        },
      },
      {
        id: 'careful',
        label: {
          en: 'Wait quietly until the auction is over. Safe, but you need time left.',
          fa: 'بی‌صدا بمانید تا حراج تمام شود. مطمئن است، ولی وقت لازم دارد.',
        },
      },
      {
        id: 'kind',
        label: {
          en: 'Open the door and tell the weaver’s story. It works best if you shared every clue.',
          fa: 'در را باز کنید و داستان بافنده را بگویید. وقتی بهترین نتیجه را دارد که همهٔ سرنخ‌ها را به اشتراک گذاشته باشید.',
        },
      },
    ],
    traits: THING_TRAITS,
  },
  {
    id: 'comet',
    order: ['place', 'code', 'suspect'],
    title: { en: 'The Night of the Comet', fa: 'شب دنباله‌دار' },
    intro: {
      en: 'A comet passes tonight for the first time in eighty years, and the telescope’s lens is gone.',
      fa: 'امشب بعد از هشتاد سال دنباله‌داری رد می‌شود، ولی عدسی تلسکوپ نیست.',
    },
    code: {
      title: { en: 'The lens box', fa: 'جعبهٔ عدسی' },
      intro: {
        en: 'The box needs four different digits, 1 to 9.',
        fa: 'جعبه با چهار رقم متفاوت از ۱ تا ۹ باز می‌شود.',
      },
    },
    suspect: {
      title: { en: 'Who still has the lens?', fa: 'عدسی دست کیست؟' },
      intro: {
        en: 'The box holds only a receipt. Work out who signed it.',
        fa: 'در جعبه فقط یک رسید است. بفهمید چه کسی امضایش کرده.',
      },
    },
    place: {
      title: { en: 'The astronomer’s last stop', fa: 'آخرین جای ستاره‌شناس' },
      intro: {
        en: 'The astronomer went to one of nine places before closing time.',
        fa: 'ستاره‌شناس پیش از بسته شدن مغازه‌ها به یکی از این نُه جا رفته است.',
      },
    },
    choice: {
      title: { en: 'Minutes to go', fa: 'چند دقیقه مانده' },
      intro: {
        en: 'The sky is clear and the comet is rising. How do you get the lens?',
        fa: 'آسمان صاف است و دنباله‌دار بالا می‌آید. عدسی را چطور می‌گیرید؟',
      },
    },
    names: [
      { en: 'Shirin', fa: 'شیرین' },
      { en: 'Jonas', fa: 'یوناس' },
      { en: 'Kian', fa: 'کیان' },
      { en: 'Ines', fa: 'اینس' },
      { en: 'Parviz', fa: 'پرویز' },
      { en: 'Clara', fa: 'کلارا' },
      { en: 'Golnar', fa: 'گلنار' },
      { en: 'Tomas', fa: 'توماس' },
    ],
    choices: [
      {
        id: 'bold',
        label: {
          en: 'Race over and fit the lens on the run. It only works if you have made almost no mistakes.',
          fa: 'بدوید و عدسی را در راه نصب کنید. فقط وقتی جواب می‌دهد که تقریباً اشتباهی نکرده باشید.',
        },
      },
      {
        id: 'careful',
        label: {
          en: 'Wait for the second pass before dawn. Safe, but you need time left.',
          fa: 'منتظر گذر دوم پیش از سحر بمانید. مطمئن است، ولی وقت لازم دارد.',
        },
      },
      {
        id: 'kind',
        label: {
          en: 'Invite them to look through the telescope too. It works best if you shared every clue.',
          fa: 'او را هم به تماشا دعوت کنید. وقتی بهترین نتیجه را دارد که همهٔ سرنخ‌ها را به اشتراک گذاشته باشید.',
        },
      },
    ],
  },
  {
    id: 'caravan',
    order: ['code', 'suspect', 'place'],
    title: { en: 'The Caravanserai Well', fa: 'چاه کاروانسرا' },
    intro: {
      en: 'The caravan is thirsty and the old well is locked. The sun is already climbing.',
      fa: 'کاروان تشنه است و چاه قدیمی قفل. آفتاب دارد بالا می‌آید.',
    },
    code: {
      title: { en: 'The keeper’s room', fa: 'اتاق نگهبان' },
      intro: {
        en: 'The room opens with four different digits, 1 to 9.',
        fa: 'اتاق با چهار رقم متفاوت از ۱ تا ۹ باز می‌شود.',
      },
    },
    suspect: {
      title: { en: 'The right jar', fa: 'کوزهٔ درست' },
      intro: {
        en: 'One of eight jars holds the well’s iron key. The keeper left hints.',
        fa: 'کلید آهنی چاه در یکی از این هشت کوزه است. نگهبان نشانه‌هایی گذاشته.',
      },
    },
    place: {
      title: { en: 'The covered channel', fa: 'آبراه پوشیده' },
      intro: {
        en: 'Water still runs under one of nine spots in the caravanserai.',
        fa: 'زیر یکی از این نُه جای کاروانسرا هنوز آب می‌رود.',
      },
    },
    choice: {
      title: { en: 'Water at last', fa: 'سرانجام آب' },
      intro: { en: 'The channel is blocked by one big stone. What now?', fa: 'سنگ بزرگی راه آب را بسته. حالا چه؟' },
    },
    names: [
      { en: 'Jar with a bird', fa: 'کوزهٔ پرنده‌نشان' },
      { en: 'Jar with a fish', fa: 'کوزهٔ ماهی‌نشان' },
      { en: 'Jar with a star', fa: 'کوزهٔ ستاره‌نشان' },
      { en: 'Jar with a leaf', fa: 'کوزهٔ برگ‌نشان' },
      { en: 'Jar with a moon', fa: 'کوزهٔ ماه‌نشان' },
      { en: 'Jar with a horse', fa: 'کوزهٔ اسب‌نشان' },
      { en: 'Jar with a key', fa: 'کوزهٔ کلیدنشان' },
      { en: 'Jar with a wave', fa: 'کوزهٔ موج‌نشان' },
    ],
    choices: [
      {
        id: 'bold',
        label: {
          en: 'Pull the stone out in one go. It only works if you have made almost no mistakes.',
          fa: 'سنگ را یک‌باره بیرون بکشید. فقط وقتی جواب می‌دهد که تقریباً اشتباهی نکرده باشید.',
        },
      },
      {
        id: 'careful',
        label: {
          en: 'Dig around it, slowly. Safe, but you need time left.',
          fa: 'آرام دورش را بکنید. مطمئن است، ولی وقت لازم دارد.',
        },
      },
      {
        id: 'kind',
        label: {
          en: 'Wake the other travellers and lift together. It works best if you shared every clue.',
          fa: 'مسافران دیگر را بیدار کنید و با هم بلندش کنید. وقتی بهترین نتیجه را دارد که همهٔ سرنخ‌ها را به اشتراک گذاشته باشید.',
        },
      },
    ],
    traits: THING_TRAITS,
    places: CARAVANSERAI,
  },
  {
    id: 'theatre',
    order: ['suspect', 'code', 'place'],
    title: { en: 'The Ghost in Row Nine', fa: 'روح ردیف نهم' },
    intro: {
      en: 'Every night something moves in row nine, and tonight is opening night.',
      fa: 'هر شب چیزی در ردیف نهم تکان می‌خورد و امشب شب اول نمایش است.',
    },
    code: {
      title: { en: 'The prop room', fa: 'انبار صحنه' },
      intro: {
        en: 'The prop room opens with four different digits, 1 to 9.',
        fa: 'انبار با چهار رقم متفاوت از ۱ تا ۹ باز می‌شود.',
      },
    },
    suspect: {
      title: { en: 'Who was seen in the dark?', fa: 'چه کسی در تاریکی دیده شد؟' },
      intro: {
        en: 'Eight people have a key to the theatre. One of them is the “ghost”.',
        fa: 'هشت نفر کلید تئاتر دارند. یکی‌شان همان «روح» است.',
      },
    },
    place: {
      title: { en: 'Where does the ghost go?', fa: 'روح کجا می‌رود؟' },
      intro: {
        en: 'After every show the ghost slips away to one of nine places.',
        fa: 'روح بعد از هر نمایش به یکی از این نُه جا می‌رود.',
      },
    },
    choice: {
      title: { en: 'Face to face', fa: 'رودررو' },
      intro: {
        en: 'The “ghost” has written a play and is too shy to show it. What do you do?',
        fa: '«روح» نمایشنامه‌ای نوشته و خجالت می‌کشد نشانش بدهد. چه می‌کنید؟',
      },
    },
    names: [
      { en: 'Tomas', fa: 'توماس' },
      { en: 'Golnar', fa: 'گلنار' },
      { en: 'Clara', fa: 'کلارا' },
      { en: 'Parviz', fa: 'پرویز' },
      { en: 'Ines', fa: 'اینس' },
      { en: 'Kian', fa: 'کیان' },
      { en: 'Jonas', fa: 'یوناس' },
      { en: 'Shirin', fa: 'شیرین' },
    ],
    choices: [
      {
        id: 'bold',
        label: {
          en: 'Read it out on stage tonight. It only works if you have made almost no mistakes.',
          fa: 'همین امشب روی صحنه بخوانیدش. فقط وقتی جواب می‌دهد که تقریباً اشتباهی نکرده باشید.',
        },
      },
      {
        id: 'careful',
        label: {
          en: 'Rehearse it in secret first. Safe, but you need time left.',
          fa: 'اول پنهانی تمرینش کنید. مطمئن است، ولی وقت لازم دارد.',
        },
      },
      {
        id: 'kind',
        label: {
          en: 'Ask the writer to read it with you. It works best if you shared every clue.',
          fa: 'از نویسنده بخواهید با شما بخواندش. وقتی بهترین نتیجه را دارد که همهٔ سرنخ‌ها را به اشتراک گذاشته باشید.',
        },
      },
    ],
  },
];

export function buildMission(themeId: string, clueTarget: number, locale: Locale, rng: Rng) {
  const theme = THEMES.find((t) => t.id === themeId)!;
  const tx = (x: L) => x[locale];
  const traits = theme.traits ?? TRAITS;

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
  const combos = traits.reduce<Person[]>(
    (acc, t) => acc.flatMap((p) => t.values.map((v) => ({ ...p, [t.key]: v.id }))),
    [{}],
  );
  const people = rng.sample(combos, theme.names.length);
  const culprit = rng.int(people.length);
  const traitPool: Clue<Person>[] = traits.flatMap((t) =>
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
      facts: traits.map((t) => tx(t.values.find((v) => v.id === p[t.key])!.fact)),
    })),
    clues: uniqueClues(people, people[culprit]!, traitPool, rng, Math.min(4, clueTarget)).map((c) => tx(c.text)),
  };

  const cells = Array.from({ length: 9 }, (_, i) => i);
  const layout = rng.shuffle(theme.places ?? PLACES);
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
  const puzzles = { code: codePuzzle, suspect: suspectPuzzle, place: placePuzzle };
  return {
    title: tx(theme.title),
    intro: tx(theme.intro),
    stages: [...(theme.order ?? (['code', 'suspect', 'place'] as const)).map((k) => puzzles[k]), choicePuzzle],
  };
}
