import { roomCodeSchema, isLocale, type Locale } from '@wanger/shared';

interface Preview {
  title: string;
  description: string;
}
const SITE: Record<Locale, Preview> = {
  en: {
    title: 'Wanger Party',
    description: 'Party games for friends and family, on one screen or many. In English and Persian.',
  },
  fa: {
    title: 'ونگر پارتی',
    description: 'بازی‌های گروهی برای دوستان و خانواده، با یک گوشی یا چند گوشی. به فارسی و انگلیسی.',
  },
};
/** Says nothing about who is inside or whether the room exists, so links cannot be used to probe codes. */
const INVITE: Record<Locale, (code: string) => Preview> = {
  en: (code) => ({
    title: `Come play! Room ${code}`,
    description: 'You are invited to a Wanger Party room. Open the link, pick a name and join. No app needed.',
  }),
  fa: (code) => ({
    title: `بیا بازی! اتاق ${code}`,
    description: 'به یک اتاق ونگر پارتی دعوت شده‌ای. لینک را باز کن، یک اسم بنویس و بیا تو. نصب لازم نیست.',
  }),
};
const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Fills the page's title and link-preview tags. Messengers read these without
 * running JavaScript, so they have to be in the HTML itself.
 */
export function sharePage(
  template: string,
  publicUrl: string,
  url: string,
  game: (id: string, locale: Locale) => { name: string; tagline: string } | undefined,
): string {
  // Plain concatenation: resolving "//host" as a link would take it for another site.
  const { pathname, searchParams } = new URL(publicUrl + url);
  const lang = searchParams.get('l');
  const locale: Locale = isLocale(lang) ? lang : 'en';
  let page = SITE[locale];
  const [, section, id = ''] = pathname.split('/');
  if (section === 'room') {
    const code = roomCodeSchema.safeParse(id);
    if (code.success) page = INVITE[locale](code.data);
  } else if (section === 'games' && id) {
    const g = game(id, locale);
    if (g) page = { title: `${g.name} · ${SITE[locale].title}`, description: g.tagline };
  }
  const tags: [string, string][] = [
    ['og:type', 'website'],
    ['og:site_name', SITE[locale].title],
    ['og:locale', locale === 'fa' ? 'fa_IR' : 'en_US'],
    ['og:title', page.title],
    ['og:description', page.description],
    ['og:url', publicUrl + pathname],
    ['og:image', `${publicUrl}/share-${locale}.png`],
    ['og:image:width', '1200'],
    ['og:image:height', '630'],
  ];
  const meta = tags.map(([k, v]) => `<meta property="${k}" content="${escape(v)}" />`);
  // Invitations are for the people who got them, not for search engines.
  if (section === 'room' || section === 'tv') meta.push('<meta name="robots" content="noindex" />');
  const head = [
    `<title>${escape(page.title)}</title>`,
    `<meta name="description" content="${escape(page.description)}" />`,
    ...meta,
    '<meta name="twitter:card" content="summary_large_image" />',
  ].join('\n    ');
  // A function, because "$&" in a replacement string would be interpreted.
  return template.replace(/<!-- share:start -->[\s\S]*<!-- share:end -->/, () => head);
}
