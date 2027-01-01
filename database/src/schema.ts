import { randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  CONTENT_KINDS,
  CONTENT_STATUSES,
  LOCALES,
  ROLES,
  SESSION_STATUSES,
  type GameResult,
  type Locale,
  type PartyState,
} from '@wanger/shared';
import type { Match, SerializedSession } from '@wanger/game-engine';

const at = () => timestamp({ withTimezone: true, mode: 'date' });
const createdAt = () => at().notNull().defaultNow();
const updatedAt = () =>
  at()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const id = () => uuid().primaryKey().defaultRandom();
type Localized = Record<Locale, string>;
const newFriendCode = (): string => randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').toUpperCase();

export const roleEnum = pgEnum('role', ROLES);
export const localeEnum = pgEnum('locale', LOCALES);
export const contentStatusEnum = pgEnum('content_status', CONTENT_STATUSES);
export const contentKindEnum = pgEnum('content_kind', CONTENT_KINDS);
export const sessionStatusEnum = pgEnum('session_status', SESSION_STATUSES);

// ── Accounts ────────────────────────────────────────────────────────────────
export const users = pgTable(
  'users',
  {
    id: id(),
    role: roleEnum().notNull().default('user'),
    isGuest: boolean().notNull().default(false),
    email: text(),
    emailVerifiedAt: at(),
    suspendedUntil: at(),
    lastSeenAt: createdAt(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('users_email_unique').on(sql`lower(${t.email})`),
    index('users_guest_seen').on(t.isGuest, t.lastSeenAt),
    check('users_guest_has_no_email', sql`not (${t.isGuest} and ${t.email} is not null)`),
  ],
);
const userRef = () =>
  uuid()
    .notNull()
    .references((): AnyPgColumn => users.id, { onDelete: 'cascade' });
const optionalUserRef = () => uuid().references((): AnyPgColumn => users.id, { onDelete: 'set null' });

export const userProfiles = pgTable('user_profiles', {
  userId: userRef().primaryKey(),
  displayName: text().notNull(),
  avatar: text().notNull().default('fox'),
  bio: text().notNull().default(''),
  /** Shared deliberately by its owner. There is no search by name or email. */
  friendCode: text().notNull().unique().$defaultFn(newFriendCode),
  updatedAt: updatedAt(),
});
export const userPreferences = pgTable('user_preferences', {
  userId: userRef().primaryKey(),
  locale: localeEnum().notNull().default('en'),
  theme: text().notNull().default('system'),
  reducedMotion: boolean().notNull().default(false),
  sound: boolean().notNull().default(true),
  vibration: boolean().notNull().default(true),
  profileVisibility: text().notNull().default('friends'),
  allowFriendRequests: boolean().notNull().default(true),
  updatedAt: updatedAt(),
});
export const authenticationAccounts = pgTable(
  'authentication_accounts',
  {
    id: id(),
    userId: userRef(),
    provider: text().notNull(),
    providerAccountId: text().notNull(),
    passwordHash: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique().on(t.provider, t.providerAccountId),
    unique().on(t.userId, t.provider),
    check('auth_password_has_hash', sql`(${t.provider} = 'password') = (${t.passwordHash} is not null)`),
  ],
);
/** Only a hash of the cookie is stored, so a database leak does not expose live sessions. */
export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    tokenHash: text().notNull().unique(),
    userId: userRef(),
    userAgent: text().notNull().default(''),
    createdAt: createdAt(),
    lastUsedAt: createdAt(),
    expiresAt: at().notNull(),
  },
  (t) => [index().on(t.userId), index().on(t.expiresAt)],
);
export const authTokens = pgTable(
  'auth_tokens',
  {
    tokenHash: text().primaryKey(),
    userId: userRef(),
    purpose: text().notNull(),
    expiresAt: at().notNull(),
    usedAt: at(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId)],
);

// ── Catalog and content ─────────────────────────────────────────────────────
export const categories = pgTable('categories', {
  id: text().primaryKey(),
  icon: text().notNull(),
  name: jsonb().$type<Localized>().notNull(),
  description: jsonb().$type<Localized>().notNull(),
  keywords: text().array().notNull().default([]),
  visible: boolean().notNull().default(true),
  sortOrder: integer().notNull().default(0),
  updatedAt: updatedAt(),
});
export const subcategories = pgTable(
  'subcategories',
  {
    categoryId: text()
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    id: text().notNull(),
    name: jsonb().$type<Localized>().notNull(),
    sortOrder: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.categoryId, t.id] })],
);
/** One `category_id` column, not a join table: a game has exactly one primary category. */
export const games = pgTable(
  'games',
  {
    id: text().primaryKey(),
    categoryId: text()
      .notNull()
      .references(() => categories.id),
    subcategoryId: text(),
    status: contentStatusEnum().notNull().default('draft'),
    featured: boolean().notNull().default(false),
    sortOrder: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.categoryId, t.status)],
);
export const gameVersions = pgTable(
  'game_versions',
  {
    gameId: text()
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    version: integer().notNull(),
    releasedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.version] })],
);
export const gameLocalizations = pgTable(
  'game_localizations',
  {
    gameId: text()
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    locale: localeEnum().notNull(),
    name: text().notNull(),
    tagline: text().notNull(),
    rules: text().array().notNull(),
    scoring: text().notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.locale] })],
);
/** A host's last settings per game, offered again next time. */
export const gameConfigs = pgTable(
  'game_configs',
  {
    userId: userRef(),
    gameId: text()
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    config: jsonb().$type<Record<string, unknown>>().notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gameId] })],
);
export const favorites = pgTable(
  'favorites',
  {
    userId: userRef(),
    gameId: text()
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gameId] })],
);
export const questionPacks = pgTable(
  'question_packs',
  {
    id: id(),
    slug: text().notNull().unique(),
    kind: contentKindEnum().notNull(),
    locale: localeEnum().notNull(),
    name: text().notNull(),
    minAge: smallint().notNull().default(6),
    /** Set for a player's own pack. Only rooms its owner hosts can use it; it is never listed or published. */
    ownerId: uuid().references((): AnyPgColumn => users.id, { onDelete: 'cascade' }),
    status: contentStatusEnum().notNull().default('draft'),
    createdBy: optionalUserRef(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.status, t.locale, t.kind), index().on(t.ownerId)],
);
export const questions = pgTable(
  'questions',
  {
    id: text().primaryKey(),
    packId: uuid()
      .notNull()
      .references(() => questionPacks.id, { onDelete: 'cascade' }),
    category: text().notNull(),
    difficulty: smallint().notNull().default(1),
    text: text().notNull(),
    answers: text().array().notNull().default([]),
    explanation: text().notNull().default(''),
    createdAt: createdAt(),
    deletedAt: at(),
  },
  (t) => [index().on(t.packId), check('questions_difficulty', sql`${t.difficulty} between 1 and 3`)],
);
export const questionOptions = pgTable(
  'question_options',
  {
    questionId: text()
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    position: smallint().notNull(),
    text: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.questionId, t.position] })],
);

/** One row per person and day of use. Kept 90 days, only to count how many people return. */
export const userActivity = pgTable(
  'user_activity',
  { userId: userRef(), day: date({ mode: 'string' }).notNull() },
  (t) => [primaryKey({ columns: [t.userId, t.day] }), index().on(t.day)],
);

// ── Rooms and play ──────────────────────────────────────────────────────────
export const rooms = pgTable(
  'rooms',
  {
    id: id(),
    code: text().notNull(),
    name: text().notNull().default(''),
    hostUserId: optionalUserRef(),
    visibility: text().notNull().default('private'),
    locked: boolean().notNull().default(false),
    capacity: smallint().notNull().default(12),
    locale: localeEnum().notNull().default('en'),
    gameId: text().references(() => games.id),
    config: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    party: jsonb().$type<PartyState>(),
    tournamentMatch: text(),
    /** Age of the youngest player, as set by the host. Content rated above it is never drawn. */
    audienceAge: smallint().notNull().default(10),
    /** The host's own question packs in use here. */
    packs: uuid().array().notNull().default([]),
    /** Content already used in this room, oldest first, so that it does not come back. */
    usedContent: text().array().notNull().default([]),
    activeSessionId: uuid(),
    createdAt: createdAt(),
    lastActiveAt: createdAt(),
    closedAt: at(),
  },
  (t) => [
    // Codes may be reused once a room is closed.
    uniqueIndex('rooms_open_code')
      .on(t.code)
      .where(sql`${t.closedAt} is null`),
    index('rooms_open_activity')
      .on(t.lastActiveAt)
      .where(sql`${t.closedAt} is null`),
    check('rooms_capacity', sql`${t.capacity} between 2 and 20`),
  ],
);
export const roomPlayers = pgTable(
  'room_players',
  {
    id: text().primaryKey(),
    roomId: uuid()
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: userRef(),
    name: text().notNull(),
    avatar: text().notNull(),
    team: smallint(),
    isPrimary: boolean().notNull().default(true),
    joinedAt: createdAt(),
    leftAt: at(),
    kicked: boolean().notNull().default(false),
  },
  (t) => [
    index().on(t.roomId),
    index().on(t.userId),
    uniqueIndex('room_players_one_primary')
      .on(t.roomId, t.userId)
      .where(sql`${t.isPrimary} and ${t.leftAt} is null`),
  ],
);
export const roomInvitations = pgTable(
  'room_invitations',
  {
    id: id(),
    roomId: uuid()
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    fromUserId: userRef(),
    toUserId: userRef(),
    createdAt: createdAt(),
    respondedAt: at(),
  },
  (t) => [unique().on(t.roomId, t.toUserId), index().on(t.toUserId)],
);
export const gameSessions = pgTable(
  'game_sessions',
  {
    id: uuid().primaryKey(),
    roomId: uuid().references(() => rooms.id, { onDelete: 'set null' }),
    gameId: text()
      .notNull()
      .references(() => games.id),
    gameVersion: integer().notNull(),
    locale: localeEnum().notNull(),
    config: jsonb().$type<Record<string, unknown>>().notNull(),
    status: sessionStatusEnum().notNull(),
    startedAt: createdAt(),
    endedAt: at(),
  },
  (t) => [index().on(t.gameId, t.startedAt), index().on(t.roomId)],
);
/** Private recovery data containing hidden roles and answers. Deleted when the game ends. Never served. */
export const gameStateSnapshots = pgTable('game_state_snapshots', {
  sessionId: uuid()
    .primaryKey()
    .references(() => gameSessions.id, { onDelete: 'cascade' }),
  version: integer().notNull(),
  data: jsonb().$type<SerializedSession>().notNull(),
  updatedAt: updatedAt(),
});
/** Audit trail. The payload is left out on purpose: it can contain secrets or personal text. */
export const gameActions = pgTable(
  'game_actions',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    sessionId: uuid()
      .notNull()
      .references(() => gameSessions.id, { onDelete: 'cascade' }),
    actionId: text().notNull(),
    seatId: text().notNull(),
    type: text().notNull(),
    step: integer().notNull(),
    at: at().notNull(),
  },
  (t) => [unique().on(t.sessionId, t.actionId)],
);
export const gameRounds = pgTable(
  'game_rounds',
  {
    sessionId: uuid()
      .notNull()
      .references(() => gameSessions.id, { onDelete: 'cascade' }),
    position: integer().notNull(),
    round: integer().notNull(),
    summary: jsonb().$type<Record<string, unknown>>().notNull(),
    scores: jsonb().$type<Record<string, number>>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.position] })],
);
export const teams = pgTable(
  'teams',
  {
    id: id(),
    sessionId: uuid()
      .notNull()
      .references(() => gameSessions.id, { onDelete: 'cascade' }),
    position: smallint().notNull(),
    score: integer().notNull().default(0),
  },
  (t) => [unique().on(t.sessionId, t.position)],
);
export const teamMembers = pgTable(
  'team_members',
  {
    teamId: uuid()
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    seatId: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.seatId] })],
);
export const playerScores = pgTable(
  'player_scores',
  {
    sessionId: uuid()
      .notNull()
      .references(() => gameSessions.id, { onDelete: 'cascade' }),
    seatId: text().notNull(),
    /** Only the account owner's own seat is linked. Seats added for others on the device are not. */
    userId: optionalUserRef(),
    name: text().notNull(),
    score: integer().notNull(),
    rank: smallint().notNull(),
    won: boolean().notNull(),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.seatId] }), index().on(t.userId)],
);
export const gameResults = pgTable('game_results', {
  sessionId: uuid()
    .primaryKey()
    .references(() => gameSessions.id, { onDelete: 'cascade' }),
  result: jsonb().$type<GameResult>().notNull(),
  createdAt: createdAt(),
});

// ── Social ──────────────────────────────────────────────────────────────────
export const friendships = pgTable(
  'friendships',
  {
    /** Stored once per pair, smaller id first. */
    userA: userRef(),
    userB: userRef(),
    requestedBy: userRef(),
    acceptedAt: at(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userA, t.userB] }),
    index().on(t.userB),
    check('friendships_ordered', sql`${t.userA} < ${t.userB}`),
  ],
);
export const userBlocks = pgTable(
  'user_blocks',
  { blockerId: userRef(), blockedId: userRef(), createdAt: createdAt() },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    check('blocks_not_self', sql`${t.blockerId} <> ${t.blockedId}`),
  ],
);
export const groups = pgTable('groups', {
  id: id(),
  name: text().notNull(),
  kind: text().notNull().default('friends'),
  joinCode: text().notNull().unique(),
  ownerId: userRef(),
  createdAt: createdAt(),
});
export const groupMembers = pgTable(
  'group_members',
  {
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: userRef(),
    joinedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index().on(t.userId)],
);
export const achievements = pgTable('achievements', {
  id: text().primaryKey(),
  icon: text().notNull(),
  sortOrder: integer().notNull().default(0),
});
export const userAchievements = pgTable(
  'user_achievements',
  {
    userId: userRef(),
    achievementId: text()
      .notNull()
      .references(() => achievements.id, { onDelete: 'cascade' }),
    earnedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.achievementId] })],
);

// ── Tournaments ─────────────────────────────────────────────────────────────
export const tournaments = pgTable('tournaments', {
  id: id(),
  joinCode: text().notNull().unique(),
  name: text().notNull(),
  gameId: text()
    .notNull()
    .references(() => games.id),
  format: text().notNull(),
  entrant: text().notNull(),
  status: text().notNull().default('registration'),
  maxEntrants: smallint().notNull(),
  pointsWin: smallint().notNull().default(3),
  pointsDraw: smallint().notNull().default(1),
  matches: jsonb().$type<(Match & { roomCode?: string; scheduledAt?: string })[]>().notNull().default([]),
  ownerId: userRef(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
export const tournamentEntrants = pgTable(
  'tournament_entrants',
  {
    id: id(),
    tournamentId: uuid()
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    captainId: userRef(),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.tournamentId, t.name)],
);
export const tournamentMembers = pgTable(
  'tournament_members',
  {
    tournamentId: uuid()
      .notNull()
      .references(() => tournaments.id, { onDelete: 'cascade' }),
    entrantId: uuid()
      .notNull()
      .references(() => tournamentEntrants.id, { onDelete: 'cascade' }),
    userId: userRef(),
    // One entry per person per tournament.
  },
  (t) => [primaryKey({ columns: [t.tournamentId, t.userId] })],
);

// ── Safety and operations ───────────────────────────────────────────────────
export const reports = pgTable(
  'reports',
  {
    id: id(),
    reporterId: optionalUserRef(),
    targetUserId: optionalUserRef(),
    roomId: uuid().references(() => rooms.id, { onDelete: 'set null' }),
    reason: text().notNull(),
    details: text().notNull().default(''),
    status: text().notNull().default('open'),
    handledBy: optionalUserRef(),
    handledAt: at(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.status, t.createdAt)],
);
export const moderationActions = pgTable(
  'moderation_actions',
  {
    id: id(),
    moderatorId: optionalUserRef(),
    targetUserId: optionalUserRef(),
    reportId: uuid().references(() => reports.id, { onDelete: 'set null' }),
    action: text().notNull(),
    reason: text().notNull().default(''),
    expiresAt: at(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.targetUserId)],
);
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    actorId: optionalUserRef(),
    action: text().notNull(),
    target: text().notNull().default(''),
    details: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.createdAt)],
);
export const featureFlags = pgTable('feature_flags', {
  key: text().primaryKey(),
  enabled: boolean().notNull(),
  description: text().notNull().default(''),
  updatedAt: updatedAt(),
  updatedBy: optionalUserRef(),
});
/** Daily totals only. No user, device or address is ever attached. */
export const analyticsDaily = pgTable(
  'analytics_daily',
  {
    day: date().notNull(),
    metric: text().notNull(),
    dimension: text().notNull().default(''),
    count: integer().notNull().default(0),
    total: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.metric, t.dimension] })],
);
