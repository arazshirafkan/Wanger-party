import { and, desc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AppError, containsBlockedText, text, tournamentInputSchema } from '@wanger/shared';
import { schema, type Db, type Tx } from '@wanger/database';
import {
  buildTournament,
  defaultConfig,
  getGame,
  isFinished,
  isPlayable,
  recordResult,
  Rng,
  standings,
  type AnyGame,
  type TournamentFormat,
} from '@wanger/game-engine';
import type { Services } from '../services.ts';
import { randomCode } from '../lib/crypto.ts';
import { parse, requireAccount, requireUser } from '../lib/http.ts';

const t = schema;
type Tournament = typeof t.tournaments.$inferSelect;

/** Head-to-head games only. Team events need a game with real team scoring. */
export const fitsTournament = (game: AnyGame, entrant: string): boolean =>
  entrant === 'team' ? game.teams !== 'none' : game.competition === 'individual' && game.minPlayers <= 2;

/** Which side of a match this person plays on, or null if they are not part of it. */
export async function matchTeamFor(db: Db, ref: string, userId: string): Promise<number | null> {
  const [id, matchId] = ref.split(':') as [string, string];
  const [[row], [member]] = await Promise.all([
    db.select({ matches: t.tournaments.matches }).from(t.tournaments).where(eq(t.tournaments.id, id)),
    db
      .select({ entrantId: t.tournamentMembers.entrantId })
      .from(t.tournamentMembers)
      .where(and(eq(t.tournamentMembers.tournamentId, id), eq(t.tournamentMembers.userId, userId))),
  ]);
  const side = row?.matches
    .find((m) => m.id === matchId)
    ?.slots.findIndex((s) => s.entrant !== null && s.entrant === member?.entrantId);
  return side === undefined || side < 0 ? null : side;
}

export function tournamentRoutes(app: FastifyInstance, services: Services): void {
  const { db, rooms, content } = services;
  const byCode = async (tx: Tx, req: FastifyRequest, lock = false): Promise<Tournament> => {
    const { code } = parse(z.object({ code: z.string().trim().toUpperCase().length(8) }), req.params);
    const q = tx.select().from(t.tournaments).where(eq(t.tournaments.joinCode, code));
    const [row] = lock ? await q.for('update') : await q;
    if (!row) throw new AppError('NOT_FOUND', 404);
    return row;
  };
  const owned = async (tx: Tx, req: FastifyRequest) => {
    const row = await byCode(tx, req, true);
    if (row.ownerId !== requireUser(req).id) throw new AppError('FORBIDDEN', 403);
    return row;
  };
  const format = (x: Tournament) => x.format as TournamentFormat;

  /** The row lock serializes results, so two finishing matches cannot overwrite each other. */
  async function saveResult(id: string, matchId: string, score: [number, number]) {
    await db.transaction(async (tx) => {
      const [row] = await tx.select().from(t.tournaments).where(eq(t.tournaments.id, id)).for('update');
      const m = row?.matches.find((x) => x.id === matchId);
      if (!row || row.status !== 'running' || !m || !isPlayable(m)) return;
      if (score[0] === score[1] && row.format !== 'round-robin') return; // Tied knockout: play again.
      const matches = recordResult(format(row), row.matches, matchId, score);
      await tx
        .update(t.tournaments)
        .set({ matches, status: isFinished(matches) ? 'finished' : 'running' })
        .where(eq(t.tournaments.id, id));
    });
  }
  rooms.onFinished = (room, runner) => {
    const ref = room.data.tournamentMatch;
    const result = runner.result();
    if (!ref || !result) return;
    void (async () => {
      const [id, matchId] = ref.split(':') as [string, string];
      const score: [number, number] = [0, 0];
      for (const p of runner.players) {
        const userId = room.userOfSeat(p.id);
        const side = userId ? await matchTeamFor(db, ref, userId) : null;
        if (side !== 0 && side !== 1) continue;
        const points = result.standings.find((s) => s.id === (s.kind === 'team' ? String(p.team) : p.id))?.score ?? 0;
        score[side] = result.standings[0]?.kind === 'team' ? points : score[side] + points;
      }
      await saveResult(id, matchId, score);
    })().catch((err: unknown) => app.log.error({ err }, 'tournament result could not be saved'));
  };

  app.get('/api/tournaments', async (req) => {
    const user = requireUser(req);
    const rows = await db
      .select({
        code: t.tournaments.joinCode,
        name: t.tournaments.name,
        gameId: t.tournaments.gameId,
        status: t.tournaments.status,
        format: t.tournaments.format,
      })
      .from(t.tournaments)
      .innerJoin(
        t.tournamentMembers,
        and(eq(t.tournamentMembers.tournamentId, t.tournaments.id), eq(t.tournamentMembers.userId, user.id)),
      )
      .orderBy(desc(t.tournaments.createdAt))
      .limit(30);
    const own = await db
      .select({
        code: t.tournaments.joinCode,
        name: t.tournaments.name,
        gameId: t.tournaments.gameId,
        status: t.tournaments.status,
        format: t.tournaments.format,
      })
      .from(t.tournaments)
      .where(eq(t.tournaments.ownerId, user.id))
      .orderBy(desc(t.tournaments.createdAt))
      .limit(30);
    return { items: [...own, ...rows.filter((r) => !own.some((o) => o.code === r.code))] };
  });
  app.post('/api/tournaments', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
    const user = requireAccount(req);
    if (!content.flag('tournaments')) throw new AppError('FEATURE_DISABLED', 403);
    const body = parse(tournamentInputSchema, req.body);
    if (containsBlockedText(body.name)) throw new AppError('TEXT_BLOCKED');
    const game = getGame(body.gameId);
    if (!game || !content.isPublished(game.id) || !fitsTournament(game, body.entrant))
      throw new AppError('GAME_UNAVAILABLE', 409);
    const [row] = await db
      .insert(t.tournaments)
      .values({ ...body, ownerId: user.id, joinCode: randomCode(8) })
      .returning({ code: t.tournaments.joinCode });
    return reply.status(201).send(row);
  });
  app.get('/api/tournaments/:code', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const user = requireUser(req);
    const row = await byCode(db, req);
    const [entrants, members] = await Promise.all([
      db
        .select()
        .from(t.tournamentEntrants)
        .where(eq(t.tournamentEntrants.tournamentId, row.id))
        .orderBy(t.tournamentEntrants.createdAt),
      db
        .select({
          entrantId: t.tournamentMembers.entrantId,
          userId: t.tournamentMembers.userId,
          name: t.userProfiles.displayName,
        })
        .from(t.tournamentMembers)
        .innerJoin(t.userProfiles, eq(t.userProfiles.userId, t.tournamentMembers.userId))
        .where(eq(t.tournamentMembers.tournamentId, row.id)),
    ]);
    const mine = members.find((m) => m.userId === user.id)?.entrantId ?? null;
    return {
      code: row.joinCode,
      name: row.name,
      gameId: row.gameId,
      format: row.format,
      entrant: row.entrant,
      status: row.status,
      maxEntrants: row.maxEntrants,
      owner: row.ownerId === user.id,
      mine,
      entrants: entrants.map((e) => ({
        id: e.id,
        name: e.name,
        members: members.filter((m) => m.entrantId === e.id).map((m) => m.name),
      })),
      matches: row.matches.map(({ roomCode, ...m }) => ({
        ...m,
        playable: isPlayable(m),
        // Only the two sides and the organiser can see a match room.
        roomCode:
          row.ownerId === user.id || m.slots.some((s) => s.entrant && s.entrant === mine) ? (roomCode ?? null) : null,
      })),
      standings: row.matches.length
        ? standings(
            row.matches,
            entrants.map((e) => e.id),
            format(row),
            { win: row.pointsWin, draw: row.pointsDraw },
          )
        : [],
    };
  });
  app.post('/api/tournaments/:code/join', async (req, reply) => {
    const user = requireUser(req);
    const body = parse(z.object({ teamName: text(30, 2).optional(), entrantId: z.uuid().optional() }), req.body);
    if (body.teamName && containsBlockedText(body.teamName)) throw new AppError('TEXT_BLOCKED');
    await db.transaction(async (tx) => {
      const row = await byCode(tx, req, true);
      if (row.status !== 'registration') throw new AppError('CONFLICT', 409);
      const entrants = await tx
        .select()
        .from(t.tournamentEntrants)
        .where(eq(t.tournamentEntrants.tournamentId, row.id));
      let entrantId = row.entrant === 'team' ? body.entrantId : undefined;
      if (entrantId && !entrants.some((e) => e.id === entrantId)) throw new AppError('NOT_FOUND', 404);
      if (!entrantId) {
        if (entrants.length >= row.maxEntrants) throw new AppError('ROOM_FULL', 409);
        const wanted = row.entrant === 'team' ? body.teamName : user.displayName;
        if (!wanted) throw new AppError('VALIDATION', 400, { field: 'teamName' });
        let name = wanted;
        for (let n = 2; entrants.some((e) => e.name === name); n++) name = `${wanted} ${n}`;
        const [e] = await tx
          .insert(t.tournamentEntrants)
          .values({ tournamentId: row.id, name, captainId: user.id })
          .returning({ id: t.tournamentEntrants.id });
        entrantId = e!.id;
      }
      const added = await tx
        .insert(t.tournamentMembers)
        .values({ tournamentId: row.id, entrantId, userId: user.id })
        .onConflictDoNothing()
        .returning();
      if (!added.length) throw new AppError('ALREADY_SUBMITTED', 409);
    });
    return reply.status(204).send();
  });
  app.post('/api/tournaments/:code/leave', async (req, reply) => {
    const user = requireUser(req);
    await db.transaction(async (tx) => {
      const row = await byCode(tx, req, true);
      if (row.status !== 'registration') throw new AppError('CONFLICT', 409);
      const [gone] = await tx
        .delete(t.tournamentMembers)
        .where(and(eq(t.tournamentMembers.tournamentId, row.id), eq(t.tournamentMembers.userId, user.id)))
        .returning();
      if (!gone) return;
      const rest = await tx
        .select()
        .from(t.tournamentMembers)
        .where(eq(t.tournamentMembers.entrantId, gone.entrantId))
        .limit(1);
      if (!rest.length) await tx.delete(t.tournamentEntrants).where(eq(t.tournamentEntrants.id, gone.entrantId));
    });
    return reply.status(204).send();
  });
  app.post('/api/tournaments/:code/start', async (req, reply) => {
    await db.transaction(async (tx) => {
      const row = await owned(tx, req);
      if (row.status !== 'registration') throw new AppError('CONFLICT', 409);
      const entrants = await tx
        .select()
        .from(t.tournamentEntrants)
        .where(eq(t.tournamentEntrants.tournamentId, row.id));
      const matches = buildTournament(format(row), new Rng(Rng.seed()).shuffle(entrants.map((e) => e.id)));
      await tx.update(t.tournaments).set({ matches, status: 'running' }).where(eq(t.tournaments.id, row.id));
    });
    return reply.status(204).send();
  });

  const matchParam = (req: FastifyRequest) =>
    parse(z.object({ matchId: z.string().regex(/^[MLFR]\d+(-\d+)?$/) }), req.params).matchId;
  app.post('/api/tournaments/:code/matches/:matchId/room', async (req) => {
    const user = requireUser(req);
    const row = await byCode(db, req);
    const matchId = matchParam(req);
    const m = row.matches.find((x) => x.id === matchId);
    if (!m || row.status !== 'running' || !isPlayable(m)) throw new AppError('CONFLICT', 409);
    const ref = `${row.id}:${matchId}`;
    const team = await matchTeamFor(db, ref, user.id);
    if (team === null) throw new AppError('FORBIDDEN', 403);
    if (m.roomCode && (await rooms.find(m.roomCode))) return { code: m.roomCode };
    const room = await rooms.create(
      user,
      {
        name: row.name.slice(0, 40),
        visibility: 'private',
        capacity: row.entrant === 'team' ? 20 : 2,
        locale: 'en',
        gameId: row.gameId,
        tournamentMatch: ref,
      },
      { join: false },
    );
    if (row.entrant === 'team') {
      const game = getGame(row.gameId)!;
      room.data.config = {
        ...(defaultConfig(game.fields) as Record<string, unknown>),
        ...('teamPlay' in game.fields && { teamPlay: true }),
      };
    }
    await room.join(user, team);
    // If both sides opened a room at once, the first one saved wins.
    const code = await db.transaction(async (tx) => {
      const [now] = await tx.select().from(t.tournaments).where(eq(t.tournaments.id, row.id)).for('update');
      const current = now!.matches.find((x) => x.id === matchId)!;
      if (current.roomCode && current.roomCode !== m.roomCode) return current.roomCode;
      current.roomCode = room.code;
      await tx.update(t.tournaments).set({ matches: now!.matches }).where(eq(t.tournaments.id, row.id));
      return room.code;
    });
    if (code !== room.code) await room.close('left');
    return { code };
  });
  /** Organiser only: walkovers, or matches played elsewhere. */
  app.post('/api/tournaments/:code/matches/:matchId/result', async (req, reply) => {
    const { score } = parse(
      z.object({ score: z.tuple([z.number().int().min(0).max(9999), z.number().int().min(0).max(9999)]) }),
      req.body,
    );
    const row = await db.transaction((tx) => owned(tx, req));
    const m = row.matches.find((x) => x.id === matchParam(req));
    if (!m || !isPlayable(m)) throw new AppError('CONFLICT', 409);
    if (score[0] === score[1] && row.format !== 'round-robin')
      throw new AppError('VALIDATION', 400, { field: 'score' });
    await saveResult(row.id, m.id, score);
    return reply.status(204).send();
  });
  app.put('/api/tournaments/:code/matches/:matchId/schedule', async (req, reply) => {
    const { at } = parse(z.object({ at: z.iso.datetime().nullable() }), req.body);
    await db.transaction(async (tx) => {
      const row = await owned(tx, req);
      const m = row.matches.find((x) => x.id === matchParam(req));
      if (!m) throw new AppError('NOT_FOUND', 404);
      if (at) m.scheduledAt = at;
      else delete m.scheduledAt;
      await tx.update(t.tournaments).set({ matches: row.matches }).where(eq(t.tournaments.id, row.id));
    });
    return reply.status(204).send();
  });
}
