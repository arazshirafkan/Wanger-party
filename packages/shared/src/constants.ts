export const LOCALES = ['en', 'fa'] as const;
export type Locale = (typeof LOCALES)[number];
export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);
export const localeDirection = (locale: Locale): 'rtl' | 'ltr' => (locale === 'fa' ? 'rtl' : 'ltr');

/** Stable category identifiers. Never derive these from display names. */
export const CATEGORY_IDS = [
  'word-games',
  'social-deduction',
  'trivia-knowledge',
  'guessing-deduction',
  'acting-performance',
  'drawing-visual',
  'music-audio',
  'memory-attention',
  'logic-puzzles',
  'strategy-board',
  'card-games',
  'creative-storytelling',
  'social-conversation',
  'reaction-skill',
  'cooperative-missions',
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export const ROLES = ['user', 'moderator', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = {
  'content.read': ['moderator', 'admin'],
  'content.write': ['admin'],
  'users.read': ['moderator', 'admin'],
  'users.moderate': ['moderator', 'admin'],
  'users.role': ['admin'],
  'reports.manage': ['moderator', 'admin'],
  'rooms.monitor': ['moderator', 'admin'],
  'flags.manage': ['admin'],
  'audit.read': ['admin'],
  'health.read': ['moderator', 'admin'],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof PERMISSIONS;
export const hasPermission = (role: Role, permission: Permission): boolean =>
  (PERMISSIONS[permission] as readonly Role[]).includes(role);

export const CONTENT_STATUSES = ['draft', 'review', 'published', 'archived'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const AVATARS = [
  'fox',
  'owl',
  'cat',
  'bear',
  'frog',
  'whale',
  'bee',
  'panda',
  'lion',
  'duck',
  'crab',
  'koala',
  'tiger',
  'snail',
  'robot',
  'ghost',
] as const;
export type Avatar = (typeof AVATARS)[number];

/** Choices for "youngest player" in a room. */
export const AUDIENCE_AGES = [6, 10, 13, 18] as const;
export type AudienceAge = (typeof AUDIENCE_AGES)[number];

export const ROOM_LIMITS = {
  minCapacity: 2,
  maxCapacity: 20,
  codeLength: 6,
  /** Seats one device may control, including its owner. */
  maxSeatsPerDevice: 12,
  maxTeams: 4,
} as const;

/** No 0/O, 1/I/L, or U, so codes survive being read aloud. */
export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

export const CONTENT_KINDS = ['trivia', 'act', 'secret', 'character', 'dilemma', 'five', 'draw'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

/** What people can send each other outside a game. Fixed, so nothing needs moderating. */
export const REACTIONS = {
  wave: '👋',
  laugh: '😂',
  clap: '👏',
  fire: '🔥',
  heart: '❤️',
  wow: '😮',
  party: '🎉',
  popcorn: '🍿',
} as const;
export type Reaction = keyof typeof REACTIONS;
