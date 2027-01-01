import { and, eq, isNull, lt, sql } from 'drizzle-orm';
import { schema as t, type Db } from '@wanger/database';

const DAY = 86_400_000;
/** Data retention. Runs at startup and then daily; every step is safe to repeat. */
export async function runMaintenance(db: Db, now = new Date()): Promise<void> {
  const ago = (days: number) => new Date(now.getTime() - days * DAY);
  await db.delete(t.sessions).where(lt(t.sessions.expiresAt, now));
  await db.delete(t.authTokens).where(lt(t.authTokens.expiresAt, ago(1)));
  await db
    .update(t.rooms)
    .set({ closedAt: now, activeSessionId: null })
    .where(and(isNull(t.rooms.closedAt), lt(t.rooms.lastActiveAt, ago(2))));
  // Hidden roles and answers are not kept once nobody can resume the game.
  await db.delete(t.gameStateSnapshots).where(lt(t.gameStateSnapshots.updatedAt, ago(2)));
  await db.delete(t.gameActions).where(lt(t.gameActions.at, ago(30)));
  // Guests who have not returned within the life of their session cannot come back.
  await db
    .update(t.playerScores)
    .set({ name: '' })
    .where(sql`${t.playerScores.userId} in (select id from ${t.users} where is_guest and last_seen_at < ${ago(31)})`);
  await db.delete(t.users).where(and(eq(t.users.isGuest, true), lt(t.users.lastSeenAt, ago(31))));
  await db.delete(t.userActivity).where(lt(t.userActivity.day, ago(90).toISOString().slice(0, 10)));
  await db.delete(t.auditLogs).where(lt(t.auditLogs.createdAt, ago(365)));
}
export const MAINTENANCE_INTERVAL = DAY;
