import type { Locale } from '@wanger/shared';

const en = `
The lift stopped between two floors, and then somebody knocked from outside.
On Monday morning every cat in the city was wearing a hat.
Grandmother said she had been a pirate, and then she showed us the map.
The last biscuit in the jar spoke first.
The train arrived on time, which had never happened before.
When I opened the fridge, there was a door behind the milk.
The king was bored, so he put an advert in the newspaper.
A letter arrived today, posted one hundred years from now.
Nobody believed the lifeguard who said the sea had gone for lunch.
The robot asked for a day off.
Our teacher took off his glasses and started to float.
The smallest house in the village had the longest queue.
It had been raining soup for three days.
The detective looked at the empty cage and began to laugh.
At exactly midnight, all the statues changed places.
I only wanted to return a library book.
The dragon had an appointment with the dentist.
Somebody had painted the moon green overnight.
The map was clear: the treasure was under our school.
My shadow refused to come home with me.
There was only one rule at the hotel: never press the eighth button.
The football rolled into the forest and came back with a note.
The wedding was going well until the cake moved.
Two strangers sat on the same bench with the same suitcase.
The astronaut phoned home and a parrot answered.
In our family, everyone can talk to one kind of animal. Mine was the worst.
The magician forgot the second half of the trick.
The old phone in the cellar rang for the first time.
Every time the baker sneezed, something in town disappeared.
The shortest superhero in the world was late for work.`;
const fa = `
آسانسور بین دو طبقه ایستاد و یک نفر از بیرون در زد.
صبح شنبه همهٔ گربه‌های شهر کلاه به سر داشتند.
مادربزرگ گفت جوان که بوده دزد دریایی بوده، بعد نقشه را نشانمان داد.
آخرین بیسکویت داخل ظرف، اول از همه حرف زد.
قطار سر وقت رسید؛ چیزی که هیچ‌وقت اتفاق نیفتاده بود.
در یخچال را که باز کردم، پشت شیر یک در بود.
پادشاه حوصله‌اش سر رفته بود، پس در روزنامه آگهی داد.
امروز نامه‌ای رسید که صد سال بعد پست شده بود.
هیچ‌کس حرف نجات‌غریق را باور نکرد که می‌گفت دریا رفته ناهار بخورد.
ربات یک روز مرخصی خواست.
معلممان عینکش را برداشت و آرام از زمین بلند شد.
جلوی کوچک‌ترین خانهٔ روستا درازترین صف بود.
سه روز بود که آش از آسمان می‌بارید.
کارآگاه به قفس خالی نگاه کرد و زد زیر خنده.
درست نیمه‌شب، همهٔ مجسمه‌های شهر جایشان را عوض کردند.
من فقط می‌خواستم کتاب کتابخانه را پس بدهم.
اژدها وقت دندان‌پزشکی داشت.
شبانه یک نفر ماه را سبز کرده بود.
نقشه روشن بود: گنج زیر مدرسهٔ ماست.
سایه‌ام حاضر نشد با من به خانه برگردد.
هتل فقط یک قانون داشت: هیچ‌وقت دکمهٔ هشتم را نزنید.
توپ به جنگل غلتید و با یک یادداشت برگشت.
عروسی خوب پیش می‌رفت تا اینکه کیک تکان خورد.
دو غریبه با دو چمدان یک‌شکل روی یک نیمکت نشستند.
فضانورد به خانه زنگ زد و یک طوطی جواب داد.
در خانوادهٔ ما هر کس زبان یک حیوان را بلد است. مال من از همه بدتر بود.
شعبده‌باز نصفهٔ دوم تردستی را یادش رفت.
تلفن قدیمی زیرزمین برای اولین بار زنگ خورد.
هر بار نانوا عطسه می‌کرد، چیزی در شهر غیب می‌شد.
قدکوتاه‌ترین ابرقهرمان دنیا دیرش شده بود.`;
/** First lines, written for this project. */
export const OPENERS: Record<Locale, string[]> = { en: en.trim().split('\n'), fa: fa.trim().split('\n') };
