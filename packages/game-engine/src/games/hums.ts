import type { Locale } from '@wanger/shared';

/**
 * Well-known songs to suggest to a player who has to hum one: only the title and
 * who made it famous. No melody, lyrics or recording is included.
 */
const fa = `
مرغ سحر|محمدرضا شجریان
ای ایران|غلامحسین بنان
الهه ناز|غلامحسین بنان
کاروان|غلامحسین بنان
شد خزان|جواد بدیع‌زاده
مرا ببوس|حسن گل‌نراقی
سلطان قلب‌ها|عارف
گل گلدون من|سیمین غانم
جان مریم|محمد نوری
بوی عیدی|فرهاد
جمعه|فرهاد
گنجشکک اشی‌مشی|فرهاد
گل یخ|کوروش یغمایی
پوست شیر|ابی
خلیج فارس|ابی
هوای گریه|همایون شجریان
چرا رفتی|همایون شجریان
آهای خوشگل عاشق|فریدون آسرایی
همه چی آرومه|حمید طالب‌زاده
دوست دارم زندگی رو|سیروان خسروی
باران تویی|چارتار
آشوبم|چارتار
بهت قول می‌دم|محسن یگانه
یکی هست|مرتضی پاشایی
نگران منی|مرتضی پاشایی
می‌خوام برم کوه|محلی
دایه دایه|محلی لری
رعنا|محلی گیلکی
نوایی نوایی|محلی خراسانی
ساری گلین|محلی
جینگه جینگه ساز میاد|محلی
لالا لالا گل لاله|لالایی
تولدت مبارک|
یه توپ دارم قلقلیه|کودکانه
اتل متل توتوله|کودکانه
عمو زنجیرباف|کودکانه
لی‌لی لی‌لی حوضک|کودکانه
تاب تاب عباسی|کودکانه
خونهٔ مادربزرگه|تیتراژ کودک
زی‌زی‌گولو|تیتراژ کودک
مدرسهٔ موش‌ها|تیتراژ کودک
باز آمد بوی ماه مدرسه|سرود مدرسه`;
const en = `
Happy Birthday|
Bohemian Rhapsody|Queen
We Will Rock You|Queen
We Are the Champions|Queen
Let It Be|The Beatles
Yesterday|The Beatles
Hey Jude|The Beatles
Yellow Submarine|The Beatles
Dancing Queen|ABBA
Mamma Mia|ABBA
Imagine|John Lennon
Billie Jean|Michael Jackson
Thriller|Michael Jackson
Stayin' Alive|Bee Gees
I Will Survive|Gloria Gaynor
Hotel California|Eagles
Take On Me|a-ha
Sweet Caroline|Neil Diamond
Eye of the Tiger|Survivor
Wonderwall|Oasis
Let It Go|Frozen
Hakuna Matata|The Lion King
My Heart Will Go On|Céline Dion
Do-Re-Mi|The Sound of Music
Singin' in the Rain|Gene Kelly
The Pink Panther Theme|Henry Mancini
Star Wars Theme|John Williams
Shape of You|Ed Sheeran
Shake It Off|Taylor Swift
Rolling in the Deep|Adele
Uptown Funk|Mark Ronson and Bruno Mars
Happy|Pharrell Williams
Waka Waka|Shakira
Despacito|Luis Fonsi
Macarena|Los del Río
Baby Shark|Pinkfong
The Wheels on the Bus|Nursery rhyme
If You're Happy and You Know It|Nursery rhyme`;
const parse = (s: string) =>
  s
    .trim()
    .split('\n')
    .map((l) => l.split('|') as [string, string])
    .map(([title, artist]) => ({ title, artist }));
export const HUMS: Record<Locale, { title: string; artist: string }[]> = { en: parse(en), fa: parse(fa) };
