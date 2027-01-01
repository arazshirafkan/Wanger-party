import type { Locale } from '@wanger/shared';

/**
 * Melodies written out as note data and synthesized in the browser, so no
 * recording is ever shipped. Every composition listed is in the public domain;
 * sources are recorded in docs/content-licensing.md.
 * Format: "C4:1" is a note and its length in beats; "-" is a rest.
 */
export interface Melody {
  id: string;
  title: Record<Locale, string[]>;
  composer: Record<Locale, string>;
  tempo: number;
  notes: string;
}
const TRAD = { en: 'Traditional', fa: 'سنتی' };

export const MELODIES: Melody[] = [
  {
    id: 'twinkle',
    title: { en: ['Twinkle Twinkle Little Star', 'Twinkle Twinkle'], fa: ['چشمک بزن ستاره', 'ستاره کوچولو'] },
    composer: { en: 'Traditional French', fa: 'سنتی فرانسوی' },
    tempo: 110,
    notes: 'C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2',
  },
  {
    id: 'ode-to-joy',
    title: { en: ['Ode to Joy', 'Symphony No 9'], fa: ['سرود شادی', 'سمفونی ۹ بتهوون'] },
    composer: { en: 'Ludwig van Beethoven', fa: 'لودویگ فان بتهوون' },
    tempo: 120,
    notes: 'E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 E4:1.5 D4:0.5 D4:2',
  },
  {
    id: 'fur-elise',
    title: { en: ['Für Elise', 'Fur Elise'], fa: ['برای الیزه', 'الیزه'] },
    composer: { en: 'Ludwig van Beethoven', fa: 'لودویگ فان بتهوون' },
    tempo: 140,
    notes:
      'E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4:1.5 C4:0.5 E4:0.5 A4:0.5 B4:1.5 E4:0.5 G#4:0.5 B4:0.5 C5:1.5',
  },
  {
    id: 'fate',
    title: { en: ["Beethoven's Fifth", 'Symphony No 5', 'Fifth Symphony'], fa: ['سمفونی ۵ بتهوون', 'سمفونی پنجم'] },
    composer: { en: 'Ludwig van Beethoven', fa: 'لودویگ فان بتهوون' },
    tempo: 150,
    notes: '-:0.5 G4:0.5 G4:0.5 G4:0.5 D#4:3 -:0.5 F4:0.5 F4:0.5 F4:0.5 D4:3',
  },
  {
    id: 'jingle-bells',
    title: { en: ['Jingle Bells'], fa: ['جینگل بلز', 'زنگوله‌ها'] },
    composer: { en: 'James Pierpont', fa: 'جیمز پیرپونت' },
    tempo: 160,
    notes:
      'E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:0.5 E4:4 F4:1 F4:1 F4:1.5 F4:0.5 F4:1 E4:1 E4:1 E4:1 D4:1 D4:1 E4:1 D4:2 G4:2',
  },
  {
    id: 'frere-jacques',
    title: { en: ['Frère Jacques', 'Brother John', 'Are You Sleeping'], fa: ['فرره ژاک', 'برادر ژاک'] },
    composer: { en: 'Traditional French', fa: 'سنتی فرانسوی' },
    tempo: 120,
    notes: 'C4:1 D4:1 E4:1 C4:1 C4:1 D4:1 E4:1 C4:1 E4:1 F4:1 G4:2 E4:1 F4:1 G4:2',
  },
  {
    id: 'mary-lamb',
    title: { en: ['Mary Had a Little Lamb'], fa: ['بره کوچولوی مری', 'مری یک بره داشت'] },
    composer: TRAD,
    tempo: 120,
    notes: 'E4:1 D4:1 C4:1 D4:1 E4:1 E4:1 E4:2 D4:1 D4:1 D4:2 E4:1 G4:1 G4:2',
  },
  {
    id: 'london-bridge',
    title: { en: ['London Bridge Is Falling Down', 'London Bridge'], fa: ['پل لندن'] },
    composer: TRAD,
    tempo: 130,
    notes: 'G4:1.5 A4:0.5 G4:1 F4:1 E4:1 F4:1 G4:2 D4:1 E4:1 F4:2 E4:1 F4:1 G4:2',
  },
  {
    id: 'old-macdonald',
    title: { en: ['Old MacDonald Had a Farm', 'Old MacDonald'], fa: ['مزرعه مک‌دونالد پیر', 'مزرعه پدربزرگ'] },
    composer: TRAD,
    tempo: 140,
    notes: 'G4:1 G4:1 G4:1 D4:1 E4:1 E4:1 D4:2 B4:1 B4:1 A4:1 A4:1 G4:3',
  },
  {
    id: 'row-boat',
    title: { en: ['Row Row Row Your Boat', 'Row Your Boat'], fa: ['پارو بزن قایقت را', 'پارو بزن'] },
    composer: TRAD,
    tempo: 130,
    notes: 'C4:1.5 C4:1.5 C4:1 D4:0.5 E4:1.5 E4:1 D4:0.5 E4:1 F4:0.5 G4:3',
  },
  {
    id: 'greensleeves',
    title: { en: ['Greensleeves'], fa: ['گرین‌اسلیوز', 'آستین سبز'] },
    composer: { en: 'Traditional English', fa: 'سنتی انگلیسی' },
    tempo: 130,
    notes:
      'A4:1 C5:2 D5:1 E5:1.5 F5:0.5 E5:1 D5:2 B4:1 G4:1.5 A4:0.5 B4:1 C5:2 A4:1 A4:1.5 G#4:0.5 A4:1 B4:2 G#4:1 E4:2',
  },
  {
    id: 'canon',
    title: { en: ['Canon in D', 'Pachelbel Canon'], fa: ['کانن در ر ماژور', 'کانن پاخلبل'] },
    composer: { en: 'Johann Pachelbel', fa: 'یوهان پاخلبل' },
    tempo: 100,
    notes: 'F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2',
  },
  {
    id: 'nachtmusik',
    title: { en: ['Eine kleine Nachtmusik', 'A Little Night Music'], fa: ['موسیقی کوچک شبانه', 'سرناد شماره ۱۳'] },
    composer: { en: 'Wolfgang Amadeus Mozart', fa: 'ولفگانگ آمادئوس موتسارت' },
    tempo: 140,
    notes:
      'G4:1.5 D4:0.5 G4:1.5 D4:0.5 G4:0.5 D4:0.5 G4:0.5 B4:0.5 D5:2 C5:1.5 A4:0.5 C5:1.5 A4:0.5 C5:0.5 A4:0.5 F#4:0.5 A4:0.5 D4:2',
  },
  {
    id: 'william-tell',
    title: { en: ['William Tell Overture', 'William Tell'], fa: ['اورتور ویلیام تل', 'ویلیام تل'] },
    composer: { en: 'Gioachino Rossini', fa: 'جواکینو روسینی' },
    tempo: 150,
    notes:
      'C4:0.25 C4:0.25 C4:0.5 C4:0.25 C4:0.25 C4:0.5 C4:0.25 C4:0.25 F4:0.5 G4:0.5 A4:0.5 C4:0.25 C4:0.25 C4:0.5 C4:0.25 C4:0.25 F4:0.5 A4:0.25 A4:0.25 G4:0.5 E4:0.5 C4:0.5',
  },
  {
    id: 'yankee-doodle',
    title: { en: ['Yankee Doodle'], fa: ['یانکی دودل'] },
    composer: TRAD,
    tempo: 160,
    notes: 'C4:1 C4:1 D4:1 E4:1 C4:1 E4:1 D4:2 C4:1 C4:1 D4:1 E4:1 C4:2 B3:2',
  },
  {
    id: 'amazing-grace',
    title: { en: ['Amazing Grace'], fa: ['شکوه شگفت‌انگیز', 'امیزینگ گریس'] },
    composer: TRAD,
    tempo: 90,
    notes: 'G3:1 C4:2 E4:0.5 C4:0.5 E4:2 D4:1 C4:2 A3:1 G3:2 G3:1 C4:2 E4:0.5 C4:0.5 E4:2 D4:1 G4:3',
  },
  {
    id: 'swan-lake',
    title: { en: ['Swan Lake'], fa: ['دریاچه قو'] },
    composer: { en: 'Pyotr Ilyich Tchaikovsky', fa: 'پیوتر ایلیچ چایکوفسکی' },
    tempo: 100,
    notes:
      'E5:2 A4:0.5 B4:0.5 C5:0.5 D5:0.5 E5:1.5 C5:0.5 E5:1.5 C5:0.5 E5:1.5 A4:0.5 C5:0.5 A4:0.5 F4:0.5 C5:0.5 A4:2',
  },
  {
    id: 'auld-lang-syne',
    title: { en: ['Auld Lang Syne'], fa: ['روزگار قدیم', 'آلد لنگ ساین'] },
    composer: { en: 'Traditional Scottish', fa: 'سنتی اسکاتلندی' },
    tempo: 100,
    notes: 'C4:1 F4:1.5 F4:0.5 F4:1 A4:1 G4:1.5 F4:0.5 G4:1 A4:1 F4:1.5 F4:0.5 A4:1 C5:1 D5:3',
  },
  {
    id: 'silent-night',
    title: { en: ['Silent Night'], fa: ['شب خاموش', 'شب آرام'] },
    composer: { en: 'Franz Xaver Gruber', fa: 'فرانتس زاور گروبر' },
    tempo: 90,
    notes: 'G4:1.5 A4:0.5 G4:1 E4:3 G4:1.5 A4:0.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3',
  },
  {
    id: 'bridal-chorus',
    title: { en: ['Bridal Chorus', 'Here Comes the Bride', 'Wedding March'], fa: ['مارش عروسی', 'عروس می‌آید'] },
    composer: { en: 'Richard Wagner', fa: 'ریشارد واگنر' },
    tempo: 90,
    notes:
      'C4:1 F4:0.75 F4:0.25 F4:2 C4:1 G4:0.75 E4:0.25 F4:2 C4:1 F4:0.75 A4:0.25 A#4:1 A4:0.5 G4:0.5 F4:1 E4:0.5 F4:0.5 G4:2',
  },
  {
    id: 'turkish-march',
    title: { en: ['Turkish March', 'Rondo alla Turca'], fa: ['مارش ترکی', 'روندو آلا تورکا'] },
    composer: { en: 'Wolfgang Amadeus Mozart', fa: 'ولفگانگ آمادئوس موتسارت' },
    tempo: 130,
    notes:
      'B4:0.25 A4:0.25 G#4:0.25 A4:0.25 C5:1 D5:0.25 C5:0.25 B4:0.25 C5:0.25 E5:1 F5:0.25 E5:0.25 D#5:0.25 E5:0.25 B5:0.25 A5:0.25 G#5:0.25 A5:0.25 B5:0.25 A5:0.25 G#5:0.25 A5:0.25 C6:1',
  },
  {
    id: 'mountain-king',
    title: {
      en: ['In the Hall of the Mountain King', 'Hall of the Mountain King'],
      fa: ['در تالار پادشاه کوهستان', 'پادشاه کوهستان'],
    },
    composer: { en: 'Edvard Grieg', fa: 'ادوارد گریگ' },
    tempo: 130,
    notes:
      'A3:0.5 B3:0.5 C4:0.5 D4:0.5 E4:0.5 C4:0.5 E4:1 D#4:0.5 B3:0.5 D#4:1 D4:0.5 A#3:0.5 D4:1 A3:0.5 B3:0.5 C4:0.5 D4:0.5 E4:0.5 C4:0.5 E4:0.5 A4:0.5 G4:0.5 E4:0.5 C4:0.5 E4:0.5 G4:2',
  },
  {
    id: 'happy-birthday',
    title: { en: ['Happy Birthday', 'Happy Birthday to You'], fa: ['تولدت مبارک', 'تولد تولد'] },
    composer: { en: 'Patty and Mildred Hill', fa: 'پتی و میلدرد هیل' },
    tempo: 110,
    notes:
      'G4:0.75 G4:0.25 A4:1 G4:1 C5:1 B4:2 G4:0.75 G4:0.25 A4:1 G4:1 D5:1 C5:2 G4:0.75 G4:0.25 G5:1 E5:1 C5:1 B4:1 A4:1 F5:0.75 F5:0.25 E5:1 C5:1 D5:1 C5:2',
  },
  {
    id: 'korobeiniki',
    title: { en: ['Korobeiniki', 'Tetris'], fa: ['کوروبینیکی', 'آهنگ تتریس', 'تتریس', 'آتاری'] },
    composer: { en: 'Traditional Russian', fa: 'سنتی روسی' },
    tempo: 150,
    notes:
      'E5:1 B4:0.5 C5:0.5 D5:1 C5:0.5 B4:0.5 A4:1 A4:0.5 C5:0.5 E5:1 D5:0.5 C5:0.5 B4:1.5 C5:0.5 D5:1 E5:1 C5:1 A4:1 A4:2',
  },
  {
    id: 'spring',
    title: {
      en: ['Spring', 'The Four Seasons', 'Spring from The Four Seasons'],
      fa: ['بهار ویوالدی', 'چهار فصل', 'بهار'],
    },
    composer: { en: 'Antonio Vivaldi', fa: 'آنتونیو ویوالدی' },
    tempo: 100,
    notes:
      'C4:0.5 E4:0.5 E4:0.5 E4:0.5 D4:0.25 C4:0.25 G4:1.5 G4:0.25 F4:0.25 E4:0.5 E4:0.5 E4:0.5 D4:0.25 C4:0.25 G4:1.5',
  },
  {
    id: 'can-can',
    title: { en: ['Can-Can', 'Galop Infernal', 'Orpheus in the Underworld'], fa: ['کن‌کن', 'رقص کن‌کن'] },
    composer: { en: 'Jacques Offenbach', fa: 'ژاک اوفنباخ' },
    tempo: 150,
    notes:
      'C4:2 D4:0.5 F4:0.5 E4:0.5 D4:0.5 G4:1 G4:1 G4:0.5 A4:0.5 E4:0.5 F4:0.5 D4:1 D4:1 D4:0.5 F4:0.5 E4:0.5 D4:0.5 C4:0.5 C5:0.5 B4:0.5 A4:0.5 G4:0.5 F4:0.5 E4:0.5 D4:0.5 C4:2',
  },
  {
    id: 'blue-danube',
    title: { en: ['The Blue Danube', 'Blue Danube'], fa: ['دانوب آبی', 'والس دانوب آبی'] },
    composer: { en: 'Johann Strauss II', fa: 'یوهان اشتراوس دوم' },
    tempo: 170,
    notes: 'D4:1 D4:1 F#4:1 A4:1 A4:2 A5:1 A5:2 F#5:1 F#5:2 D4:1 D4:1 F#4:1 A4:1 A4:2 A5:1 A5:2 G5:1 G5:2',
  },
  {
    id: 'brahms-lullaby',
    title: { en: ["Brahms's Lullaby", 'Lullaby', 'Cradle Song'], fa: ['لالایی برامس', 'لالایی'] },
    composer: { en: 'Johannes Brahms', fa: 'یوهانس برامس' },
    tempo: 80,
    notes:
      'E4:0.5 E4:0.5 G4:1.5 E4:0.5 E4:1 G4:2 E4:0.5 G4:0.5 C5:1 B4:1.5 A4:0.5 A4:1 G4:1 D4:0.5 E4:0.5 F4:1 D4:1 D4:0.5 E4:0.5 F4:2 D4:0.5 F4:0.5 B4:0.5 A4:0.5 G4:1 B4:1 C5:2',
  },
  {
    id: 'minuet-in-g',
    title: { en: ['Minuet in G', 'Minuet'], fa: ['منوئه در سل ماژور', 'منوئت'] },
    composer: { en: 'Christian Petzold', fa: 'کریستیان پتسولد' },
    tempo: 130,
    notes: 'D5:1 G4:0.5 A4:0.5 B4:0.5 C5:0.5 D5:1 G4:1 G4:1 E5:1 C5:0.5 D5:0.5 E5:0.5 F#5:0.5 G5:1 G4:1 G4:1',
  },
  {
    id: 'cucaracha',
    title: { en: ['La Cucaracha'], fa: ['لا کوکاراچا'] },
    composer: { en: 'Traditional Mexican', fa: 'سنتی مکزیکی' },
    tempo: 130,
    notes:
      'C4:0.5 C4:0.5 C4:0.5 F4:1.5 A4:1 C4:0.5 C4:0.5 C4:0.5 F4:1.5 A4:2 F4:1 F4:0.5 E4:0.5 E4:0.5 D4:0.5 D4:0.5 C4:1.5',
  },
  {
    id: 'donna-e-mobile',
    title: { en: ['La donna è mobile', 'La donna e mobile', 'Rigoletto'], fa: ['زن بی‌ثبات است', 'ریگولتو'] },
    composer: { en: 'Giuseppe Verdi', fa: 'جوزپه وردی' },
    tempo: 160,
    notes: 'E4:1 E4:1 E4:1 G4:1.5 F4:0.5 D4:2 -:1 D4:1 D4:1 D4:1 F4:1.5 E4:0.5 C4:2',
  },
  {
    id: 'sakura',
    title: { en: ['Sakura Sakura', 'Sakura'], fa: ['ساکورا', 'شکوفه‌های گیلاس'] },
    composer: { en: 'Traditional Japanese', fa: 'سنتی ژاپنی' },
    tempo: 80,
    notes: 'A4:1 A4:1 B4:2 A4:1 A4:1 B4:2 A4:1 B4:1 C5:1 B4:1 A4:1 B4:0.5 A4:0.5 F4:2',
  },
];
