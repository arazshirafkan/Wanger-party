import type { CategoryId, Locale } from '@wanger/shared';

export interface GameText {
  name: string;
  tagline: string;
  rules: string[];
  scoring: string;
}
export interface GameSeed {
  id: string;
  categoryId: CategoryId;
  subcategoryId: string;
  featured: boolean;
  text: Record<Locale, GameText>;
}

/** Player-facing copy for every playable game. Mechanics live in @wanger/game-engine. */
export const GAME_CATALOG: GameSeed[] = [
  {
    id: 'name-place-animal-thing',
    categoryId: 'word-games',
    subcategoryId: 'letters',
    featured: true,
    text: {
      en: {
        name: 'Name, Place, Animal, Thing',
        tagline: 'One letter, every category, not enough time.',
        rules: [
          'Each round has one letter.',
          'Write one answer per category that starts with that letter.',
          'When someone fills every box, everyone else has eight seconds left.',
          'Then check each other’s answers and reject the ones that do not count.',
        ],
        scoring:
          'A unique answer earns full points. A shared answer earns fewer. Wrong, rejected and empty boxes earn nothing.',
      },
      fa: {
        name: 'اسم فامیل',
        tagline: 'یک حرف، همهٔ ستون‌ها و وقتی که کم می‌آید.',
        rules: [
          'هر دور یک حرف دارد.',
          'برای هر ستون جوابی بنویس که با همان حرف شروع شود.',
          'وقتی یک نفر همه را پر کند، بقیه فقط هشت ثانیه وقت دارند.',
          'بعد جواب‌های هم را ببینید و هر کدام را که قبول ندارید رد کنید.',
        ],
        scoring: 'جواب یکتا امتیاز کامل می‌گیرد و جواب تکراری امتیاز کمتر. جواب غلط، ردشده یا خالی امتیازی ندارد.',
      },
    },
  },
  {
    id: 'word-chain',
    categoryId: 'word-games',
    subcategoryId: 'chains',
    featured: false,
    text: {
      en: {
        name: 'Word Chain',
        tagline: 'Your word starts where mine ended.',
        rules: [
          'Take turns saying a word.',
          'It must start with the last letter of the word before it.',
          'No word can be used twice.',
          'Run out of time and you lose a life. The last player standing gets a bonus.',
          'With the open dictionary, other players can challenge a word.',
        ],
        scoring: 'One point per letter, plus 15 for the last player standing.',
      },
      fa: {
        name: 'زنجیرهٔ کلمات',
        tagline: 'کلمهٔ تو از آخر کلمهٔ من شروع می‌شود.',
        rules: [
          'به نوبت کلمه بگویید.',
          'هر کلمه باید با حرف آخر کلمهٔ قبلی شروع شود.',
          'هیچ کلمه‌ای دو بار قبول نیست.',
          'اگر وقتت تمام شود یک جان از دست می‌دهی. آخرین بازیکن باقی‌مانده جایزه می‌گیرد.',
          'در حالت واژه‌نامهٔ باز، بقیه می‌توانند به کلمه اعتراض کنند.',
        ],
        scoring: 'هر حرف یک امتیاز دارد و آخرین بازیکن ۱۵ امتیاز اضافه می‌گیرد.',
      },
    },
  },
  {
    id: 'mafia',
    categoryId: 'social-deduction',
    subcategoryId: 'factions',
    featured: true,
    text: {
      en: {
        name: 'Mafia',
        tagline: 'Somebody at this table is lying.',
        rules: [
          'Everyone gets a secret role.',
          'At night the mafia chooses a target, the doctor protects someone, and the detective checks someone.',
          'Everyone else taps “sleep” so nobody can tell who acted.',
          'By day, talk it over and vote one player out.',
          'Town wins when the mafia is gone. The mafia wins when it matches the town in number.',
          'The jester, if included, wins by being voted out.',
          'More roles can be switched on: a godfather the detective cannot spot, a sniper with one bullet, and a tough one who survives the first attack.',
        ],
        scoring: 'Everyone on the winning side earns 20 points, or 30 if they survived.',
      },
      fa: {
        name: 'مافیا',
        tagline: 'یک نفر سر این میز دروغ می‌گوید.',
        rules: [
          'هر کس یک نقش مخفی می‌گیرد.',
          'شب، مافیا هدف را انتخاب می‌کند، دکتر یک نفر را نجات می‌دهد و کارآگاه یک نفر را استعلام می‌گیرد.',
          'بقیه «خواب» را می‌زنند تا معلوم نشود چه کسی کاری کرده است.',
          'روز، صحبت کنید و با رأی یک نفر را بیرون کنید.',
          'شهر وقتی می‌برد که مافیایی نماند. مافیا وقتی می‌برد که تعدادش با بقیه برابر شود.',
          'اگر دلقک در بازی باشد، با بیرون رفتن در رأی‌گیری می‌برد.',
          'نقش‌های دیگری هم هست که می‌توانید روشن کنید: پدرخوانده که کارآگاه پیدایش نمی‌کند، تک‌تیرانداز با یک تیر و رویین‌تن که از حملهٔ اول جان به در می‌برد.',
        ],
        scoring: 'هر عضو گروه برنده ۲۰ امتیاز می‌گیرد و اگر زنده مانده باشد ۳۰ امتیاز.',
      },
    },
  },
  {
    id: 'general-knowledge',
    categoryId: 'trivia-knowledge',
    subcategoryId: 'mixed',
    featured: true,
    text: {
      en: {
        name: 'General Knowledge',
        tagline: 'Quick questions from eight topics.',
        rules: [
          'Everyone answers the same question at the same time.',
          'Pick an option or type the answer, depending on the settings.',
          'You get one answer per question.',
          'The correct answer and a short explanation appear when everyone is done.',
        ],
        scoring: 'Harder questions are worth more: 75, 100 or 125 points, plus up to 50 for speed.',
      },
      fa: {
        name: 'اطلاعات عمومی',
        tagline: 'سؤال‌های سریع از هشت موضوع.',
        rules: [
          'همه هم‌زمان به یک سؤال جواب می‌دهند.',
          'بسته به تنظیمات، گزینه را انتخاب کن یا جواب را بنویس.',
          'برای هر سؤال فقط یک بار می‌توانی جواب بدهی.',
          'وقتی همه جواب دادند، پاسخ درست و توضیح کوتاهی نشان داده می‌شود.',
        ],
        scoring: 'سؤال سخت‌تر امتیاز بیشتری دارد: ۷۵، ۱۰۰ یا ۱۲۵ امتیاز، به‌علاوهٔ حداکثر ۵۰ امتیاز سرعت.',
      },
    },
  },
  {
    id: 'twenty-questions',
    categoryId: 'guessing-deduction',
    subcategoryId: 'questions',
    featured: false,
    text: {
      en: {
        name: 'Twenty Questions',
        tagline: 'Is it bigger than a shoebox?',
        rules: [
          'One player keeps a secret.',
          'The others take turns asking yes-or-no questions.',
          'On your turn you can guess instead of asking. Both use up a question.',
          'If a guess is close but not exact, the keeper decides.',
        ],
        scoring:
          'The solver gets 10 points plus one for each question left. Everyone who asked gets 2. If nobody solves it, the keeper gets 10.',
      },
      fa: {
        name: 'بیست سؤالی',
        tagline: 'توی جیب جا می‌شود؟',
        rules: [
          'یک نفر رازی را نگه می‌دارد.',
          'بقیه به نوبت سؤالی می‌پرسند که جوابش بله یا نه باشد.',
          'در نوبتت می‌توانی به جای سؤال، حدس بزنی. هر دو یک سؤال کم می‌کند.',
          'اگر حدس نزدیک باشد ولی دقیق نباشد، رازدار تصمیم می‌گیرد.',
        ],
        scoring:
          'کسی که درست حدس بزند ۱۰ امتیاز به‌علاوهٔ یک امتیاز برای هر سؤال باقی‌مانده می‌گیرد. هر کس سؤال پرسیده ۲ امتیاز دارد. اگر کسی نفهمد، رازدار ۱۰ امتیاز می‌گیرد.',
      },
    },
  },
  {
    id: 'who-am-i',
    categoryId: 'guessing-deduction',
    subcategoryId: 'characters',
    featured: false,
    text: {
      en: {
        name: 'Who Am I?',
        tagline: 'Everyone knows who you are. Except you.',
        rules: [
          'You are given a character that everyone except you can see.',
          'On your turn, ask a yes-or-no question and the others vote on the answer.',
          'You can also guess, take a clue or pass.',
          'Play goes on until everyone has guessed or runs out of turns.',
        ],
        scoring: '20 points for solving it, plus 5 for each turn you had left. Each clue costs 5.',
      },
      fa: {
        name: 'من کی‌ام؟',
        tagline: 'همه می‌دانند تو کی هستی، جز خودت.',
        rules: [
          'به تو شخصیتی داده می‌شود که همه جز خودت می‌بینند.',
          'در نوبتت یک سؤال بله یا نه بپرس تا بقیه با رأی جواب بدهند.',
          'می‌توانی حدس بزنی، سرنخ بگیری یا رد کنی.',
          'بازی تا وقتی ادامه دارد که همه حدس بزنند یا نوبتشان تمام شود.',
        ],
        scoring: 'حدس درست ۲۰ امتیاز دارد، به‌علاوهٔ ۵ امتیاز برای هر نوبت باقی‌مانده. هر سرنخ ۵ امتیاز کم می‌کند.',
      },
    },
  },
  {
    id: 'charades',
    categoryId: 'acting-performance',
    subcategoryId: 'mime',
    featured: true,
    text: {
      en: {
        name: 'Charades',
        tagline: 'No talking. Just flailing.',
        rules: [
          'Split into teams.',
          'The actor sees a prompt and acts it out without speaking.',
          'Teammates call out guesses.',
          'The actor taps “Correct” or “Pass” and gets the next prompt.',
          'The other team can see the prompt and keeps an eye on the rules.',
        ],
        scoring: 'One point for the team per correct prompt. Passing can cost a point if you turn that on.',
      },
      fa: {
        name: 'پانتومیم',
        tagline: 'حرف زدن ممنوع، دست تکان دادن آزاد.',
        rules: [
          'گروه‌بندی کنید.',
          'بازیگر کلمه را می‌بیند و بدون حرف زدن اجرا می‌کند.',
          'هم‌گروهی‌ها بلند حدس می‌زنند.',
          'بازیگر «درست» یا «رد» را می‌زند و کلمهٔ بعدی را می‌گیرد.',
          'گروه مقابل کلمه را می‌بیند و داور است.',
        ],
        scoring: 'هر کلمهٔ درست یک امتیاز برای گروه است. اگر فعال کنید، رد کردن یک امتیاز کم می‌کند.',
      },
    },
  },
  {
    id: 'sketch-guess',
    categoryId: 'drawing-visual',
    subcategoryId: 'guess',
    featured: true,
    text: {
      en: {
        name: 'Sketch & Guess',
        tagline: 'It is obviously a windmill.',
        rules: [
          'The artist picks one of three words and draws it.',
          'Everyone else watches live and types guesses.',
          'Small typos are fine.',
          'No letters or numbers in the drawing.',
        ],
        scoring:
          'Guessers earn 50 to 100 points depending on speed. The artist earns up to 100, based on how many people got it.',
      },
      fa: {
        name: 'بکش و حدس بزن',
        tagline: 'معلوم است دیگر، آسیاب بادی است!',
        rules: [
          'نقاش یکی از سه کلمه را انتخاب می‌کند و می‌کشد.',
          'بقیه هم‌زمان نگاه می‌کنند و حدس می‌نویسند.',
          'غلط املایی کوچک اشکالی ندارد.',
          'نوشتن حرف و عدد در نقاشی ممنوع است.',
        ],
        scoring:
          'حدس درست بسته به سرعت ۵۰ تا ۱۰۰ امتیاز دارد. نقاش هم بر اساس تعداد حدس‌های درست تا ۱۰۰ امتیاز می‌گیرد.',
      },
    },
  },
  {
    id: 'guess-the-song',
    categoryId: 'music-audio',
    subcategoryId: 'melodies',
    featured: false,
    text: {
      en: {
        name: 'Guess the Song',
        tagline: 'You know this one. What is it called?',
        rules: [
          'Listen to a melody and name it.',
          'Melodies are classic tunes, played by your device.',
          'In DJ mode, players take turns playing their own music out loud and typing in the title for the server to check.',
          'Turn your sound on.',
        ],
        scoring:
          '50 points for the right title plus up to 50 for speed. In DJ mode the DJ scores when someone gets it.',
      },
      fa: {
        name: 'آهنگ را حدس بزن',
        tagline: 'این را بلدی! اسمش چه بود؟',
        rules: [
          'به ملودی گوش بده و اسمش را بگو.',
          'ملودی‌ها قطعه‌های کلاسیک هستند و دستگاه خودت آن‌ها را می‌نوازد.',
          'در حالت دی‌جی، بازیکن‌ها به نوبت آهنگ خودشان را بلند پخش می‌کنند و اسمش را می‌نویسند تا سرور بررسی کند.',
          'صدای دستگاه را روشن کن.',
        ],
        scoring:
          'اسم درست ۵۰ امتیاز دارد، به‌علاوهٔ حداکثر ۵۰ امتیاز سرعت. در حالت دی‌جی، اگر کسی درست بگوید دی‌جی هم امتیاز می‌گیرد.',
      },
    },
  },
  {
    id: 'memory-cards',
    categoryId: 'memory-attention',
    subcategoryId: 'pairs',
    featured: false,
    text: {
      en: {
        name: 'Memory Cards',
        tagline: 'It was right there a second ago.',
        rules: [
          'Turn over two cards.',
          'If they match, they stay open.',
          'In turns mode everyone shares one board, and a match gives you another go.',
          'In race mode everyone gets the same layout on their own board.',
          'Later rounds get bigger.',
        ],
        scoring: '10 points per pair. In race mode, clearing the board quickly and in few moves adds up to 100.',
      },
      fa: {
        name: 'کارت حافظه',
        tagline: 'همین الان همین‌جا بود!',
        rules: [
          'دو کارت را برگردان.',
          'اگر جفت باشند، باز می‌مانند.',
          'در حالت نوبتی همه یک صفحه دارند و هر جفت یک نوبت اضافه می‌دهد.',
          'در حالت مسابقه هر کس صفحهٔ خودش را با چیدمان یکسان دارد.',
          'دورهای بعد بزرگ‌ترند.',
        ],
        scoring: 'هر جفت ۱۰ امتیاز. در حالت مسابقه، تمام کردن سریع و با حرکت کم تا ۱۰۰ امتیاز اضافه دارد.',
      },
    },
  },
  {
    id: 'would-you-rather',
    categoryId: 'social-conversation',
    subcategoryId: 'choices',
    featured: true,
    text: {
      en: {
        name: 'Would You Rather',
        tagline: 'Two options. No escape.',
        rules: [
          'Everyone picks one of two options in secret.',
          'The results appear together.',
          'Voting can be public or anonymous.',
          'Add your own questions in the settings.',
        ],
        scoring: 'Voting with the majority earns 10 points. You can turn scoring off and just talk.',
      },
      fa: {
        name: 'این یا آن؟',
        tagline: 'دو گزینه، بدون راه فرار.',
        rules: [
          'هر کس مخفیانه یکی از دو گزینه را انتخاب می‌کند.',
          'نتیجه‌ها با هم نشان داده می‌شوند.',
          'رأی‌گیری می‌تواند علنی یا ناشناس باشد.',
          'سؤال‌های خودتان را در تنظیمات اضافه کنید.',
        ],
        scoring: 'هم‌رأی شدن با اکثریت ۱۰ امتیاز دارد. می‌توانید امتیاز را خاموش کنید و فقط گپ بزنید.',
      },
    },
  },
  {
    id: 'truth-or-lie',
    categoryId: 'social-conversation',
    subcategoryId: 'bluffs',
    featured: false,
    text: {
      en: {
        name: 'Truth or Lie',
        tagline: 'Two truths, one lie, a straight face.',
        rules: [
          'Write two true things about yourself and one lie.',
          'Each player’s statements are shown in random order.',
          'Everyone else votes for the lie.',
          'Keep it kind. Anything hurtful can be reported.',
        ],
        scoring: 'Spotting the lie earns 20 points. You earn 10 for each person you fool.',
      },
      fa: {
        name: 'راست یا دروغ',
        tagline: 'دو راست، یک دروغ و قیافهٔ جدی.',
        rules: [
          'دو چیز راست و یک دروغ دربارهٔ خودت بنویس.',
          'جمله‌های هر نفر با ترتیب تصادفی نشان داده می‌شود.',
          'بقیه به جملهٔ دروغ رأی می‌دهند.',
          'مهربان باشید. هر چیز آزاردهنده را می‌توان گزارش کرد.',
        ],
        scoring: 'پیدا کردن دروغ ۲۰ امتیاز دارد. برای هر نفری که گول بزنی ۱۰ امتیاز می‌گیری.',
      },
    },
  },
  {
    id: 'rock-paper-scissors',
    categoryId: 'reaction-skill',
    subcategoryId: 'duels',
    featured: false,
    text: {
      en: {
        name: 'Rock Paper Scissors',
        tagline: 'Settle it properly.',
        rules: [
          'Everyone chooses at the same time.',
          'Choices are revealed once all are in.',
          'Rock beats scissors, scissors beat paper, paper beats rock.',
          'With more than two players you score against every opponent.',
          'If you do not choose in time, you lose to everyone who did.',
        ],
        scoring:
          'One point per opponent beaten. A two-player match ends as soon as one side has a majority. Ties go to sudden death.',
      },
      fa: {
        name: 'سنگ کاغذ قیچی',
        tagline: 'این‌جوری حلش کنید.',
        rules: [
          'همه هم‌زمان انتخاب می‌کنند.',
          'وقتی همه انتخاب کردند، دست‌ها رو می‌شود.',
          'سنگ قیچی را می‌برد، قیچی کاغذ را و کاغذ سنگ را.',
          'با بیش از دو نفر، در برابر هر حریف امتیاز می‌گیری.',
          'اگر به‌موقع انتخاب نکنی، به همهٔ کسانی که انتخاب کرده‌اند می‌بازی.',
        ],
        scoring:
          'هر حریفی که ببری یک امتیاز دارد. بازی دونفره با رسیدن یک نفر به اکثریت تمام می‌شود. مساوی به وقت اضافه می‌رود.',
      },
    },
  },
  {
    id: 'five-second-challenge',
    categoryId: 'reaction-skill',
    subcategoryId: 'pressure',
    featured: true,
    text: {
      en: {
        name: 'Five-Second Challenge',
        tagline: 'Name three yellow things. Go!',
        rules: [
          'Tap start and a prompt appears.',
          'Say three answers before the time runs out.',
          'The others vote on whether it counts.',
          'If you are not in the same room, switch to typed answers and allow more time.',
        ],
        scoring: '10 points for each prompt you complete.',
      },
      fa: {
        name: 'چالش پنج ثانیه',
        tagline: 'سه چیز زرد بگو. زود باش!',
        rules: [
          'شروع را بزن تا سؤال نشان داده شود.',
          'پیش از تمام شدن وقت سه جواب بگو.',
          'بقیه رأی می‌دهند که قبول است یا نه.',
          'اگر کنار هم نیستید، جواب نوشتاری را انتخاب کنید و وقت را بیشتر کنید.',
        ],
        scoring: 'هر سؤال کامل ۱۰ امتیاز دارد.',
      },
    },
  },
  {
    id: 'mystery-mission',
    categoryId: 'cooperative-missions',
    subcategoryId: 'mystery',
    featured: true,
    text: {
      en: {
        name: 'Mystery Mission',
        tagline: 'You each hold part of the answer.',
        rules: [
          'You are one team with one clock.',
          'Clues are split between players. Read yours out or share it to the board.',
          'Crack the code, name the person, find the place.',
          'An answer counts once most of the team agrees on it.',
          'Mistakes cost time. Hints are limited.',
          'Your last decision and how you played choose the ending.',
        ],
        scoring: '100 points per stage solved, plus a bonus for the ending and time left. Each mistake costs 10.',
      },
      fa: {
        name: 'مأموریت راز',
        tagline: 'هر کدام بخشی از جواب را دارید.',
        rules: [
          'یک گروه هستید با یک زمان مشترک.',
          'سرنخ‌ها بین بازیکن‌ها پخش شده‌اند. سرنخت را بخوان یا روی تابلو بگذار.',
          'رمز را باز کنید، فرد را پیدا کنید و محل را بیابید.',
          'جواب وقتی ثبت می‌شود که بیشتر گروه موافق باشند.',
          'اشتباه وقت کم می‌کند. راهنمایی محدود است.',
          'تصمیم آخر و شیوهٔ بازی شما پایان داستان را می‌سازد.',
        ],
        scoring: 'هر مرحله ۱۰۰ امتیاز دارد، به‌علاوهٔ جایزهٔ پایان و زمان باقی‌مانده. هر اشتباه ۱۰ امتیاز کم می‌کند.',
      },
    },
  },
  {
    id: 'code-breaking',
    categoryId: 'logic-puzzles',
    subcategoryId: 'codes',
    featured: true,
    text: {
      en: {
        name: 'Code Breaker',
        tagline: 'One lock. Everybody is listening for the click.',
        rules: [
          'Everyone tries to crack the same secret code at the same time.',
          'Tap a full row of digits and try the lock.',
          'A filled dot means a right digit in the right place. A ring means a right digit in the wrong place.',
          'The dots do not say which digit they belong to.',
          'You see how close the others are, but not what they tried.',
        ],
        scoring: 'Cracking the code earns 20 points, plus 10 for every guess you did not need.',
      },
      fa: {
        name: 'رمزشکنی',
        tagline: 'یک قفل، و همه منتظر صدای تق.',
        rules: [
          'همه هم‌زمان دنبال یک رمز مخفی‌اند.',
          'یک ردیف کامل رقم بزن و قفل را امتحان کن.',
          'دایرهٔ پر یعنی رقم درست در جای درست. حلقه یعنی رقم درست در جای اشتباه.',
          'دایره‌ها نمی‌گویند مال کدام رقم‌اند.',
          'می‌بینی بقیه چقدر نزدیک‌اند، ولی نه اینکه چه زده‌اند.',
        ],
        scoring: 'باز کردن قفل ۲۰ امتیاز دارد، به‌علاوهٔ ۱۰ امتیاز برای هر حدسی که لازم نشد.',
      },
    },
  },
  {
    id: 'dots-and-boxes',
    categoryId: 'strategy-board',
    subcategoryId: 'territory',
    featured: true,
    text: {
      en: {
        name: 'Dots and Boxes',
        tagline: 'One line too many and the whole row is theirs.',
        rules: [
          'Take turns drawing a line between two neighbouring dots.',
          'Whoever draws the fourth side of a box owns it.',
          'Closing a box gives you another turn, straight away.',
          'If you run out of time, a line is drawn for you at random.',
          'The game ends when the board is full.',
        ],
        scoring: 'One point for every box you own.',
      },
      fa: {
        name: 'نقطه‌خط',
        tagline: 'یک خط اشتباه و کل ردیف مال حریف است.',
        rules: [
          'به نوبت بین دو نقطهٔ کنار هم خط بکشید.',
          'هر کس ضلع چهارم یک خانه را بکشد، صاحب آن می‌شود.',
          'بستن خانه همان لحظه یک نوبت دیگر می‌دهد.',
          'اگر وقتت تمام شود، یک خط تصادفی به جای تو کشیده می‌شود.',
          'بازی با پر شدن صفحه تمام می‌شود.',
        ],
        scoring: 'هر خانه یک امتیاز دارد.',
      },
    },
  },
  {
    id: 'haft-khabis',
    categoryId: 'card-games',
    subcategoryId: 'shedding',
    featured: true,
    text: {
      en: {
        name: 'Haft Khabis',
        tagline: 'The Iranian card classic: get rid of your hand before the wicked seven finds you.',
        rules: [
          'On your turn, play a card that matches the suit or the number on the table. If you cannot, take one.',
          'Seven: the next player takes two cards, or answers with another seven and passes on a bigger bill.',
          'Eight: you play again. Ace: the next player misses a turn. Ten: play changes direction.',
          'Two: give one of your cards to somebody. Jack: fits on anything and chooses the next suit.',
          'The first player with no cards wins the round. Every family plays it a little differently, so sevens and twos have switches.',
        ],
        scoring: 'The winner of a round gets one point for every card the others still hold.',
      },
      fa: {
        name: 'هفت خبیث',
        tagline: 'پیش از آنکه هفت سراغت بیاید، دستت را خالی کن.',
        rules: [
          'نوبتت که شد، کارتی بازی کن که خال یا عددش با کارت رو یکی باشد. اگر نداری، یک کارت بردار.',
          'هفت: نفر بعدی دو کارت جریمه می‌شود، مگر با هفت جواب بدهد و جریمهٔ سنگین‌تر را به بعدی بفرستد.',
          'هشت: دوباره بازی می‌کنی. آس: نفر بعدی یک نوبت می‌سوزد. ده: جهت بازی عوض می‌شود.',
          'دو: یکی از کارت‌هایت را به هر کس خواستی بده. سرباز: روی همه‌چیز می‌نشیند و خال بعدی را تعیین می‌کند.',
          'اولین کسی که کارتش تمام شود دست را می‌برد. هر خانواده کمی جور دیگر بازی می‌کند، پس قانون هفت و دو را می‌شود خاموش کرد.',
        ],
        scoring: 'برندهٔ هر دست به ازای هر کارتی که در دست بقیه مانده یک امتیاز می‌گیرد.',
      },
    },
  },
  {
    id: 'chain-story',
    categoryId: 'creative-storytelling',
    subcategoryId: 'chain',
    featured: true,
    text: {
      en: {
        name: 'Chain Story',
        tagline: 'You only saw the last line. So did everybody else.',
        rules: [
          'Everyone gets a story with a first line and adds one more.',
          'Then all stories move to the next player.',
          'Before writing you see only the last line, unless the host shows the whole story.',
          'When the sheets are full, read each story together.',
          'Everyone votes for the best line, without knowing who wrote it.',
        ],
        scoring: '10 points for every vote one of your lines gets.',
      },
      fa: {
        name: 'داستان زنجیره‌ای',
        tagline: 'فقط خط آخر را دیده‌ای. بقیه هم همین‌طور.',
        rules: [
          'به هر کس داستانی با یک خط اول می‌رسد و یک خط به آن اضافه می‌کند.',
          'بعد همهٔ داستان‌ها به نفر بعدی می‌رسند.',
          'پیش از نوشتن فقط خط آخر را می‌بینی، مگر اینکه میزبان همهٔ داستان را نشان بدهد.',
          'برگه‌ها که پر شد، داستان‌ها را یکی‌یکی با هم بخوانید.',
          'هر کس به بهترین خط رأی می‌دهد، بی‌آنکه بداند چه کسی نوشته.',
        ],
        scoring: 'هر رأی به خط تو ۱۰ امتیاز دارد.',
      },
    },
  },
];

/**
 * Ideas with a reserved primary category. They are documentation and taxonomy
 * tests only: none are shown to players, because none are implemented.
 * Similar ideas are merged into one entry or kept as modes of an existing game.
 */
export const ROADMAP: Record<CategoryId, string[]> = {
  'word-games': [
    'word-association',
    'forbidden-words',
    'word-building',
    'alphabet-challenge',
    'rhyming-challenge',
    'synonym-antonym-challenge',
    'hangman',
    'crossword-tiles',
    'poetry-completion',
    'proverb-completion',
  ],
  'social-deduction': [
    'werewolf',
    'undercover-location',
    'rebel-cell',
    'secret-role',
    'hidden-traitor',
    'murder-mystery',
  ],
  'trivia-knowledge': [
    'geography-quiz',
    'history-quiz',
    'science-quiz',
    'sports-quiz',
    'cinema-quiz',
    'music-knowledge-quiz',
    'technology-quiz',
    'flag-quiz',
    'logo-quiz',
    'nature-quiz',
    'literature-quiz',
  ],
  'guessing-deduction': [
    'guess-the-character',
    'guess-the-object',
    'guess-the-location',
    'guess-the-animal',
    'guess-the-movie',
    'forehead-words',
    'guess-from-clues',
  ],
  'acting-performance': [
    'silent-acting',
    'emotion-acting',
    'character-imitation',
    'scene-performance',
    'movie-scene-acting',
    'improvised-roleplay',
  ],
  'drawing-visual': [
    'blind-drawing',
    'collaborative-drawing',
    'progressive-drawing',
    'draw-from-description',
    'drawing-relay',
  ],
  'music-audio': [
    'guess-the-singer',
    'guess-the-instrument',
    'sound-recognition',
    'animal-sound-recognition',
    'hum-the-melody',
    'rhythm-challenge',
    'sound-effects-challenge',
  ],
  'memory-attention': [
    'kims-game',
    'remember-the-objects',
    'sequence-memory',
    'number-sequence',
    'visual-memory',
    'audio-memory',
    'spot-the-difference',
  ],
  'logic-puzzles': [
    'sudoku',
    'logic-riddles',
    'mathematical-puzzles',
    'pattern-recognition',
    'mystery-case',
    'visual-puzzles',
    'escape-room-challenges',
    'deduction-puzzles',
  ],
  'strategy-board': [
    'chess',
    'checkers',
    'backgammon',
    'tic-tac-toe',
    'four-in-a-row',
    'sea-battle',
    'ludo',
    'territory-control',
    'resource-management',
  ],
  'card-games': ['colour-shedding', 'crazy-eights', 'go-fish', 'rummy', 'hearts', 'hokm', 'collection-cards'],
  'creative-storytelling': [
    'three-word-story',
    'continue-the-story',
    'random-story-builder',
    'story-from-images',
    'invent-a-product',
    'create-a-character',
    'fictional-advertisement',
  ],
  'social-conversation': [
    'never-have-i-ever',
    'this-or-that',
    'how-well-do-you-know-me',
    'most-likely-to',
    'guess-my-preference',
    'shared-memories',
    'personality-questions',
  ],
  'reaction-skill': [
    'fast-answer',
    'reaction-test',
    'typing-speed',
    'coordination-challenge',
    'quick-calculation',
    'timing-challenge',
  ],
  'cooperative-missions': [
    'cooperative-escape-room',
    'treasure-hunt',
    'rescue-mission',
    'timed-team-mission',
    'collaborative-problem-solving',
    'survival-mission',
    'cooperative-code-breaking',
  ],
};
