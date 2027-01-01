import type { CategoryId, Locale } from '@wanger/shared';

export interface CategorySeed {
  id: CategoryId;
  icon: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  keywords: string[];
  subcategories: { id: string; name: Record<Locale, string> }[];
}
type Row = [CategoryId, string, string, string, string, string, string[], [string, string, string][]];
const rows: Row[] = [
  [
    'word-games',
    'letters',
    'Word Games',
    'بازی‌های کلمه‌ای',
    'Race through letters, vocabulary and wordplay.',
    'مسابقه با حرف‌ها، واژه‌ها و بازی‌های زبانی.',
    ['vocabulary', 'spelling', 'letters', 'اسم فامیل', 'کلمه'],
    [
      ['letters', 'Letter races', 'مسابقهٔ حروف'],
      ['chains', 'Word chains', 'زنجیرهٔ کلمه'],
      ['poetry', 'Poetry and proverbs', 'شعر و ضرب‌المثل'],
    ],
  ],
  [
    'social-deduction',
    'mask',
    'Social Deduction',
    'نقش مخفی',
    'Hidden roles, careful lies and a vote at the end.',
    'نقش‌های پنهان، بلوف‌های حساب‌شده و رأی‌گیری آخر.',
    ['bluff', 'roles', 'vote', 'مافیا', 'نقش'],
    [
      ['factions', 'Hidden teams', 'گروه‌های مخفی'],
      ['traitor', 'Find the traitor', 'خائن را پیدا کن'],
    ],
  ],
  [
    'trivia-knowledge',
    'bulb',
    'Trivia & Knowledge',
    'اطلاعات عمومی',
    'Quizzes with answers you can look up afterwards.',
    'مسابقه‌هایی که جوابشان را بعداً هم می‌توان بررسی کرد.',
    ['quiz', 'facts', 'questions', 'کوییز', 'دانستنی'],
    [
      ['mixed', 'Mixed topics', 'موضوع‌های گوناگون'],
      ['world', 'World and places', 'جهان و مکان‌ها'],
      ['culture', 'Culture', 'فرهنگ'],
    ],
  ],
  [
    'guessing-deduction',
    'magnifier',
    'Guessing & Deduction',
    'حدس و استنتاج',
    'Ask the right question and close in on the answer.',
    'سؤال درست بپرس و به جواب نزدیک شو.',
    ['clues', 'questions', 'بیست سؤالی', 'حدس'],
    [
      ['questions', 'Question games', 'بازی‌های پرسشی'],
      ['characters', 'Characters', 'شخصیت‌ها'],
    ],
  ],
  [
    'acting-performance',
    'stage',
    'Acting & Performance',
    'نمایش و اجرا',
    'Say it without saying it.',
    'بدون حرف زدن بگو.',
    ['charades', 'mime', 'پانتومیم', 'اجرا'],
    [
      ['mime', 'Mime', 'پانتومیم'],
      ['improv', 'Improvisation', 'بداهه'],
    ],
  ],
  [
    'drawing-visual',
    'pencil',
    'Drawing & Visual',
    'نقاشی و تصویر',
    'Draw badly, guess brilliantly.',
    'بد بکش، عالی حدس بزن.',
    ['draw', 'sketch', 'نقاشی', 'طراحی'],
    [
      ['guess', 'Draw and guess', 'بکش و حدس بزن'],
      ['together', 'Draw together', 'نقاشی گروهی'],
    ],
  ],
  [
    'music-audio',
    'note',
    'Music & Audio',
    'موسیقی و صدا',
    'Name the tune before anyone else.',
    'زودتر از همه اسم آهنگ را بگو.',
    ['songs', 'melody', 'آهنگ', 'ملودی'],
    [
      ['melodies', 'Melodies', 'ملودی‌ها'],
      ['sounds', 'Sounds', 'صداها'],
    ],
  ],
  [
    'memory-attention',
    'cards',
    'Memory & Attention',
    'حافظه و تمرکز',
    'Look closely. It will not stay on screen.',
    'خوب نگاه کن، زیاد نمی‌ماند.',
    ['memory', 'pairs', 'حافظه', 'تمرکز'],
    [
      ['pairs', 'Pairs', 'جفت‌ها'],
      ['sequence', 'Sequences', 'توالی‌ها'],
    ],
  ],
  [
    'logic-puzzles',
    'puzzle',
    'Logic & Puzzles',
    'منطق و معما',
    'Patterns, codes and satisfying solutions.',
    'الگو، رمز و راه‌حل‌های دلچسب.',
    ['logic', 'maths', 'معما', 'منطق'],
    [
      ['codes', 'Codes', 'رمزها'],
      ['numbers', 'Number puzzles', 'معماهای عددی'],
    ],
  ],
  [
    'strategy-board',
    'pawn',
    'Strategy & Board',
    'استراتژی و تخته‌ای',
    'Think two moves ahead.',
    'دو حرکت جلوتر فکر کن.',
    ['board', 'chess', 'شطرنج', 'تخته نرد'],
    [
      ['classic', 'Classic boards', 'تخته‌ای کلاسیک'],
      ['territory', 'Territory', 'قلمرو'],
    ],
  ],
  [
    'card-games',
    'suits',
    'Card Games',
    'بازی‌های کارتی',
    'A deck, a table and a good memory.',
    'یک دست کارت، یک میز و حافظهٔ خوب.',
    ['cards', 'deck', 'کارت', 'ورق'],
    [
      ['shedding', 'Shedding games', 'خلاص شدن از کارت‌ها'],
      ['tricks', 'Trick taking', 'دست‌بری'],
    ],
  ],
  [
    'creative-storytelling',
    'book',
    'Creative & Storytelling',
    'خلاقیت و داستان',
    'Start a story and hand it over.',
    'داستان را شروع کن و به بعدی بسپار.',
    ['story', 'imagination', 'داستان', 'خلاقیت'],
    [
      ['chain', 'Chain stories', 'داستان زنجیره‌ای'],
      ['invention', 'Inventions', 'اختراع‌ها'],
    ],
  ],
  [
    'social-conversation',
    'chat',
    'Social & Conversation',
    'گفت‌وگو و آشنایی',
    'Find out what your friends would really do.',
    'ببین دوستانت واقعاً چه کار می‌کنند.',
    ['icebreaker', 'opinions', 'آشنایی', 'گفتگو'],
    [
      ['choices', 'Choices', 'انتخاب‌ها'],
      ['bluffs', 'Truth and lies', 'راست و دروغ'],
    ],
  ],
  [
    'reaction-skill',
    'bolt',
    'Reaction & Skill',
    'سرعت و مهارت',
    'Fast hands, faster thinking.',
    'دست سریع، فکر سریع‌تر.',
    ['fast', 'reflex', 'سرعت', 'واکنش'],
    [
      ['duels', 'Duels', 'دوئل'],
      ['pressure', 'Under pressure', 'زیر فشار زمان'],
    ],
  ],
  [
    'cooperative-missions',
    'compass',
    'Cooperative Missions',
    'مأموریت‌های گروهی',
    'Everybody wins, or nobody does.',
    'یا همه می‌برند یا هیچ‌کس.',
    ['teamwork', 'mission', 'همکاری', 'مأموریت'],
    [
      ['mystery', 'Mysteries', 'رازها'],
      ['escape', 'Escapes', 'فرارها'],
    ],
  ],
];
export const CATEGORIES: CategorySeed[] = rows.map(([id, icon, en, fa, den, dfa, keywords, subs]) => ({
  id,
  icon,
  name: { en, fa },
  description: { en: den, fa: dfa },
  keywords,
  subcategories: subs.map(([sid, sen, sfa]) => ({ id: sid, name: { en: sen, fa: sfa } })),
}));
