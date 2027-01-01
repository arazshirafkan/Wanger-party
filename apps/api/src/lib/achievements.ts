import { sql } from 'drizzle-orm';
import { schema, type Tx } from '@wanger/database';

const { playerScores: p, gameSessions: g, userAchievements } = schema;

/** Derived from saved results, so achievements cannot be claimed by a client. */
export async function awardAchievements(tx: Tx, userIds: string[], context: { party: boolean }): Promise<void> {
  if (!userIds.length) return;
  const { rows } = await tx.execute<{ user_id: string; played: number; won: number; kinds: number; teams: number }>(sql`
    select ${p.userId} as user_id, count(*)::int as played, count(*) filter (where ${p.won})::int as won,
      count(distinct ${g.gameId})::int as kinds,
      count(*) filter (where ${g.gameId} in ('charades', 'mystery-mission') and ${p.won})::int as teams
    from ${p} join ${g} on ${g.id} = ${p.sessionId}
    where ${p.userId} in (${sql.join(
      userIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
    group by ${p.userId}`);
  const earned = rows.flatMap((r) =>
    (
      [
        ['first-game', r.played >= 1],
        ['first-win', r.won >= 1],
        ['ten-games', r.played >= 10],
        ['ten-wins', r.won >= 10],
        ['five-games-explored', r.kinds >= 5],
        ['team-player', r.teams >= 1],
        ['party-night', context.party],
      ] as const
    )
      .filter(([, ok]) => ok)
      .map(([achievementId]) => ({ userId: r.user_id, achievementId })),
  );
  if (earned.length) await tx.insert(userAchievements).values(earned).onConflictDoNothing();
}
