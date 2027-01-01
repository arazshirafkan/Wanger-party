import { z } from 'zod';
import {
  AUDIENCE_AGES,
  AVATARS,
  CATEGORY_IDS,
  CONTENT_KINDS,
  CONTENT_STATUSES,
  LOCALES,
  ROLES,
  ROOM_CODE_ALPHABET,
  ROOM_LIMITS,
} from './constants.ts';
import { cleanText } from './text.ts';

/** Player-visible text: control characters removed, trimmed, bounded. */
export const text = (max: number, min = 1) =>
  z
    .string()
    .max(max * 4)
    .transform(cleanText)
    .pipe(z.string().min(min).max(max));

export const localeSchema = z.enum(LOCALES);
export const avatarSchema = z.enum(AVATARS);
export const displayNameSchema = text(24, 2);
export const passwordSchema = z.string().min(10).max(128);
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_LIMITS.codeLength}}$`));

export const guestSchema = z.object({
  displayName: displayNameSchema,
  avatar: avatarSchema.default('fox'),
  locale: localeSchema.default('en'),
});
export const registerSchema = guestSchema.extend({
  email: emailSchema,
  password: passwordSchema,
  acceptedTerms: z.literal(true),
});
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export const emailOnlySchema = z.object({ email: emailSchema });
export const tokenSchema = z.object({ token: z.string().min(20).max(200) });
export const resetPasswordSchema = tokenSchema.extend({ password: passwordSchema });

export const updateProfileSchema = z
  .object({ displayName: displayNameSchema, avatar: avatarSchema, bio: text(160, 0) })
  .partial();

export const preferencesSchema = z
  .object({
    locale: localeSchema,
    theme: z.enum(['system', 'light', 'dark']),
    reducedMotion: z.boolean(),
    sound: z.boolean(),
    vibration: z.boolean(),
    profileVisibility: z.enum(['private', 'friends']),
    allowFriendRequests: z.boolean(),
  })
  .partial();

export const createRoomSchema = z.object({
  name: text(40, 0).default(''),
  visibility: z.enum(['private', 'public']).default('private'),
  capacity: z.number().int().min(ROOM_LIMITS.minCapacity).max(ROOM_LIMITS.maxCapacity).default(12),
  locale: localeSchema.default('en'),
  gameId: z.string().max(60).optional(),
  audienceAge: z.literal(AUDIENCE_AGES).default(10),
});

export const reportSchema = z.object({
  targetUserId: z.uuid().optional(),
  roomCode: roomCodeSchema.optional(),
  reason: z.enum(['harassment', 'inappropriate-text', 'cheating', 'child-safety', 'spam', 'other']),
  details: text(1000, 0).default(''),
});

export const partyNightSchema = z.object({
  players: z.number().int().min(2).max(20),
  minutes: z.number().int().min(10).max(240),
  categories: z.array(z.enum(CATEGORY_IDS)).max(15).default([]),
  competition: z.enum(['any', 'individual', 'team', 'cooperative']).default('any'),
  minAge: z.union([z.literal(6), z.literal(10), z.literal(13)]).default(6),
  energy: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
});
export type PartyNightInput = z.infer<typeof partyNightSchema>;

export const contentItemInputSchema = z
  .object({
    category: z.string().regex(/^[a-z0-9-]{1,40}$/),
    difficulty: z.number().int().min(1).max(3),
    text: text(300),
    answers: z.array(text(120)).max(12).default([]),
    options: z.array(text(120)).max(6).default([]),
    explanation: text(400, 0).default(''),
  })
  .superRefine((item, ctx) => {
    if (item.options.length === 1) ctx.addIssue({ code: 'custom', message: 'options', path: ['options'] });
    if (item.options.length > 1 && item.answers.length > 0 && !item.options.includes(item.answers[0]!)) {
      ctx.addIssue({ code: 'custom', message: 'answer must be one of the options', path: ['answers'] });
    }
  });
export type ContentItemInput = z.infer<typeof contentItemInputSchema>;

export const packInputSchema = z.object({
  kind: z.enum(CONTENT_KINDS),
  locale: localeSchema,
  name: text(80),
  minAge: z.number().int().min(4).max(18).default(6),
});
export const contentStatusSchema = z.enum(CONTENT_STATUSES);
export const roleSchema = z.enum(ROLES);

export const tournamentInputSchema = z.object({
  name: text(60, 3),
  gameId: z.string().max(60),
  format: z.enum(['single-elimination', 'double-elimination', 'round-robin']),
  entrant: z.enum(['individual', 'team']).default('individual'),
  maxEntrants: z.number().int().min(2).max(32).default(8),
  pointsWin: z.number().int().min(1).max(10).default(3),
  pointsDraw: z.number().int().min(0).max(10).default(1),
});

export const PACK_LIMITS = { packs: 20, items: 200, perRequest: 100 } as const;
export const myPackSchema = z.object({ kind: z.enum(CONTENT_KINDS), locale: localeSchema, name: text(60) });
/** One entry of a player's own pack. What `answers` and `options` mean depends on the kind; the server checks. */
export const myPackItemSchema = z.object({
  text: text(200),
  answers: z.array(text(80)).max(5).default([]),
  options: z.array(text(120)).max(4).default([]),
});
export type MyPackItem = z.infer<typeof myPackItemSchema>;
