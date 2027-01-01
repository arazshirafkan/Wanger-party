import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { schema, type Db } from '@wanger/database';
import type { GameRunner, RoundRecord, SerializedSession } from '@wanger/game-engine';
import type { AudienceAge, Locale, PartyState } from '@wanger/shared';
import { awardAchievements } from '../lib/achievements.ts';
import { loadOwnPacks } from '../modules/packs.ts';

const t = schema;
export interface StoredSeat {
  id: string;
  userId: string;
  name: string;
  avatar: string;
  team: number | null;
  isPrimary: boolean;
  joinedAt: Date;
}
export interface StoredRoom {
  id: string;
  code: string;
  name: string;
  hostUserId: string;
  visibility: 'private' | 'public';
  locked: boolean;
  capacity: number;
  locale: Locale;
  gameId: string | null;
  config: Record<string, unknown>;
  party: PartyState | null;
  tournamentMatch: string | null;
  audienceAge: AudienceAge;
  packs: string[];
  usedContent: string[];
  activeSessionId: string | null;
}
export interface ActionRow {
  actionId: string;
  seatId: string;
  type: string;
  step: number;
  at: Date;
}

/** All durable room state goes through here; the realtime code never builds queries. */
export class RoomStore {
  constructor(private db: Db) {}

  loadPacks(ids: string[]) {
    return loadOwnPacks(this.db, ids);
  }
  async create(room: Omit<StoredRoom, 'id' | 'activeSessionId'>): Promise<string> {
    const [row] = await this.db.insert(t.rooms).values(room).returning({ id: t.rooms.id });
    return row!.id;
  }
  async load(code: string) {
    const [room] = await this.db
      .select()
      .from(t.rooms)
      .where(and(eq(t.rooms.code, code), isNull(t.rooms.closedAt)));
    if (!room) return null;
    const players = await this.db
      .select()
      .from(t.roomPlayers)
      .where(eq(t.roomPlayers.roomId, room.id))
      .orderBy(t.roomPlayers.joinedAt);
    let snapshot: { data: SerializedSession; updatedAt: Date } | null = null;
    if (room.activeSessionId) {
      const [row] = await this.db
        .select()
        .from(t.gameStateSnapshots)
        .where(eq(t.gameStateSnapshots.sessionId, room.activeSessionId));
      snapshot = row ?? null;
    }
    return {
      room,
      seats: players.filter((p) => !p.leftAt),
      kicked: new Set(players.filter((p) => p.kicked).map((p) => p.userId)),
      snapshot,
    };
  }
  async save(room: StoredRoom): Promise<void> {
    const { id, ...rest } = room;
    await this.db
      .update(t.rooms)
      .set({ ...rest, lastActiveAt: new Date() })
      .where(eq(t.rooms.id, id));
  }
  async addSeat(roomId: string, seat: StoredSeat): Promise<void> {
    await this.db.insert(t.roomPlayers).values({ roomId, ...seat });
  }
  async setTeams(seats: { id: string; team: number | null }[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      for (const s of seats) await tx.update(t.roomPlayers).set({ team: s.team }).where(eq(t.roomPlayers.id, s.id));
    });
  }
  async removeSeats(ids: string[], kicked: boolean): Promise<void> {
    if (ids.length)
      await this.db.update(t.roomPlayers).set({ leftAt: new Date(), kicked }).where(inArray(t.roomPlayers.id, ids));
  }
  async close(roomId: string): Promise<void> {
    await this.db.update(t.rooms).set({ closedAt: new Date(), activeSessionId: null }).where(eq(t.rooms.id, roomId));
  }

  async startSession(roomId: string, runner: GameRunner): Promise<void> {
    const data = runner.serialize();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(t.gameSessions)
        .values({
          id: data.sessionId,
          roomId,
          gameId: data.gameId,
          gameVersion: data.gameVersion,
          locale: data.locale,
          config: data.config,
          status: data.status,
        });
      await tx.insert(t.gameStateSnapshots).values({ sessionId: data.sessionId, version: data.version, data });
      await tx.update(t.rooms).set({ activeSessionId: data.sessionId }).where(eq(t.rooms.id, roomId));
    });
  }
  async snapshot(
    data: SerializedSession,
    actions: ActionRow[],
    rounds: { position: number; record: RoundRecord }[],
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      // The version guard makes a late write harmless.
      await tx
        .update(t.gameStateSnapshots)
        .set({ version: data.version, data })
        .where(
          and(
            eq(t.gameStateSnapshots.sessionId, data.sessionId),
            sql`${t.gameStateSnapshots.version} <= ${data.version}`,
          ),
        );
      await tx.update(t.gameSessions).set({ status: data.status }).where(eq(t.gameSessions.id, data.sessionId));
      if (actions.length)
        await tx
          .insert(t.gameActions)
          .values(actions.map((a) => ({ sessionId: data.sessionId, ...a })))
          .onConflictDoNothing();
      if (rounds.length) {
        await tx
          .insert(t.gameRounds)
          .values(rounds.map(({ position, record }) => ({ sessionId: data.sessionId, position, ...record })))
          .onConflictDoNothing();
      }
    });
  }
  /** Results, scores and cleanup of private state succeed or fail together. Running it twice is harmless. */
  async finishSession(
    roomId: string,
    runner: GameRunner,
    owners: Map<string, { userId: string; isPrimary: boolean }>,
    party: boolean,
  ): Promise<void> {
    const result = runner.result();
    const snap = runner.snapshotFor([], Date.now());
    await this.db.transaction(async (tx) => {
      const [session] = await tx
        .update(t.gameSessions)
        .set({ status: runner.status, endedAt: new Date() })
        .where(and(eq(t.gameSessions.id, runner.sessionId), isNull(t.gameSessions.endedAt)))
        .returning();
      await tx.delete(t.gameStateSnapshots).where(eq(t.gameStateSnapshots.sessionId, runner.sessionId));
      await tx
        .update(t.rooms)
        .set({ activeSessionId: null })
        .where(and(eq(t.rooms.id, roomId), eq(t.rooms.activeSessionId, runner.sessionId)));
      if (!session || !result) return;

      await tx.insert(t.gameResults).values({ sessionId: session.id, result });
      const scoreOf = (seat: string, team: number | null) =>
        snap.teamScores && team !== null ? (snap.teamScores[String(team)] ?? 0) : (snap.scores[seat] ?? 0);
      const rows = runner.players.map((p) => ({ p, score: scoreOf(p.id, p.team), won: result.winners.includes(p.id) }));
      const linked = (seat: string) => {
        const o = owners.get(seat);
        return o?.isPrimary ? o.userId : null;
      };
      await tx
        .insert(t.playerScores)
        .values(
          rows.map(({ p, score, won }) => ({
            sessionId: session.id,
            seatId: p.id,
            userId: linked(p.id),
            name: p.name,
            score,
            won,
            rank: 1 + rows.filter((x) => (x.won && !won) || (x.won === won && x.score > score)).length,
          })),
        );
      if (snap.teamScores) {
        for (const [position, score] of Object.entries(snap.teamScores)) {
          const [team] = await tx
            .insert(t.teams)
            .values({ sessionId: session.id, position: Number(position), score })
            .returning({ id: t.teams.id });
          const members = runner.players.filter((p) => String(p.team) === position);
          if (members.length)
            await tx.insert(t.teamMembers).values(members.map((m) => ({ teamId: team!.id, seatId: m.id })));
        }
      }
      const userIds = runner.players.map((p) => linked(p.id)).filter((x) => x !== null);
      await awardAchievements(tx, userIds, { party });
    });
  }
}
