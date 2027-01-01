import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Trophy } from 'lucide-react';
import type { Match, TournamentFormat } from '@wanger/game-engine';
import { Badge, Button, Card, Choices, cx, Dialog, EmptyState, Select, Stepper, TextField } from '@wanger/ui';
import { AccountGate, Async, ButtonLink, CopyButton, Page } from '../components/common.tsx';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { useCatalog, useConfig, useGet, useMe, useSend } from '../lib/queries.ts';

type Status = 'registration' | 'running' | 'finished';
interface Row {
  code: string;
  name: string;
  gameId: string;
  status: Status;
  format: TournamentFormat;
}
interface Detail extends Row {
  entrant: 'individual' | 'team';
  maxEntrants: number;
  owner: boolean;
  mine: string | null;
  entrants: { id: string; name: string; members: string[] }[];
  matches: (Match & { playable: boolean; roomCode: string | null; scheduledAt?: string })[];
  standings: {
    id: string;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    points: number;
    rank: number | null;
  }[];
}

export function Tournaments() {
  const { t } = useT();
  const navigate = useNavigate();
  const catalog = useCatalog();
  const config = useConfig();
  const { me } = useMe();
  const q = useGet<{ items: Row[] }>('/api/tournaments', Boolean(me));
  const [code, setCode] = useState('');
  return (
    <Page title={t('nav.tournaments')} intro={t('cup.intro')}>
      {config && !config.tournaments ? (
        <p>{t('error.FEATURE_DISABLED')}</p>
      ) : (
        <div className="grid gap-8">
          <Card>
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void navigate(`/tournaments/${code.trim()}`);
              }}
            >
              <div className="min-w-48 flex-1">
                <TextField
                  label={t('cup.code')}
                  dir="ltr"
                  autoComplete="off"
                  maxLength={8}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
              </div>
              <Button type="submit" variant="secondary" disabled={code.trim().length !== 8}>
                {t('cup.open')}
              </Button>
            </form>
          </Card>
          {Boolean(q.data?.items.length) && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {q.data!.items.map((c) => (
                <li key={c.code}>
                  <Link
                    to={`/tournaments/${c.code}`}
                    className="grid gap-1 rounded-tile border-b-4 border-edge bg-surface p-4 hover:bg-sunken"
                  >
                    <span className="font-display text-2xl">{c.name}</span>
                    <span className="text-muted">
                      {catalog.game(c.gameId)?.name} · {t(`cup.format.${c.format}`)}
                    </span>
                    <span>
                      <Badge tone={c.status === 'running' ? 'good' : 'neutral'}>{t(`cup.status.${c.status}`)}</Badge>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <AccountGate>
            <CreateCup />
          </AccountGate>
        </div>
      )}
    </Page>
  );
}
function CreateCup() {
  const { t, n } = useT();
  const navigate = useNavigate();
  const catalog = useCatalog();
  const [name, setName] = useState('');
  const [entrant, setEntrant] = useState<'individual' | 'team'>('individual');
  const [format, setFormat] = useState<TournamentFormat>('single-elimination');
  const [maxEntrants, setMax] = useState(8);
  const [picked, setGame] = useState('');
  // Mirrors the server's rule, which still decides.
  const games = catalog.games.filter((g) =>
    entrant === 'team' ? g.teams !== 'none' : g.competition === 'individual' && g.minPlayers <= 2,
  );
  const gameId = games.some((g) => g.id === picked) ? picked : (games[0]?.id ?? '');
  const create = useSend(
    () => api<{ code: string }>('POST', '/api/tournaments', { name, entrant, format, maxEntrants, gameId }),
    { refresh: ['/api/tournaments'], onSuccess: (r) => void navigate(`/tournaments/${r.code}`) },
  );
  return (
    <Card>
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <h2 className="text-2xl">{t('cup.create')}</h2>
        <TextField label={t('cup.name')} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <Choices
          label={t('cup.entrants')}
          value={entrant}
          onChange={setEntrant}
          options={[
            ['individual', t('cup.players')],
            ['team', t('cup.teams')],
          ]}
        />
        <Select
          label={t('cup.game')}
          value={gameId}
          onChange={(e) => setGame(e.target.value)}
          options={games.map((g) => [g.id, g.name])}
        />
        <Choices
          label={t('cup.formatLabel')}
          value={format}
          onChange={setFormat}
          options={(['single-elimination', 'double-elimination', 'round-robin'] as const).map((f) => [
            f,
            t(`cup.format.${f}`),
          ])}
        />
        <Stepper
          label={t('cup.max')}
          value={maxEntrants}
          display={n(maxEntrants)}
          min={2}
          max={32}
          onChange={setMax}
          labels={{ less: t('ui.less'), more: t('ui.more') }}
        />
        <Button type="submit" loading={create.isPending} disabled={name.trim().length < 3 || !gameId}>
          {t('cup.create')}
        </Button>
      </form>
    </Card>
  );
}

export function TournamentPage() {
  const { t, n } = useT();
  const { code } = useParams();
  const navigate = useNavigate();
  const catalog = useCatalog();
  const { me, loading } = useMe();
  const url = `/api/tournaments/${code}`;
  const q = useGet<Detail>(url, Boolean(me), 8000);
  const refresh = ['/api/tournaments'];
  const [teamName, setTeamName] = useState('');
  const join = useSend((body: object) => api('POST', `${url}/join`, body), { refresh });
  const leave = useSend(() => api('POST', `${url}/leave`), { refresh });
  const start = useSend(() => api('POST', `${url}/start`), { refresh });
  const play = useSend((id: string) => api<{ code: string }>('POST', `${url}/matches/${id}/room`), {
    onSuccess: (r) => void navigate(`/room/${r.code}`, { state: { join: true } }),
  });
  const [scoring, setScoring] = useState<Detail['matches'][number] | null>(null);
  if (!me && !loading)
    return (
      <Page title={t('nav.tournaments')} intro={t('auth.signInNeeded')}>
        <ButtonLink to={`/guest?next=/tournaments/${code}`}>{t('auth.asGuest')}</ButtonLink>
      </Page>
    );
  return (
    <Page title={q.data?.name ?? t('nav.tournaments')} wide>
      <Async query={q}>
        {(d) => {
          const name = (id: string | null) => d.entrants.find((e) => e.id === id)?.name ?? t('cup.tbd');
          const groups = [...new Set(d.matches.map((m) => `${m.bracket}|${m.round}`))];
          const champion = d.status === 'finished' ? d.standings.find((s) => s.rank === 1) : undefined;
          return (
            <div className="grid gap-7">
              <p className="text-lg text-muted">
                {[
                  catalog.game(d.gameId)?.name,
                  t(`cup.format.${d.format}`),
                  t(`cup.status.${d.status}`),
                  t('cup.count', { used: n(d.entrants.length), max: n(d.maxEntrants) }),
                ].join(' · ')}
              </p>
              {champion && (
                <p className="flex items-center gap-4 rounded-tile border-b-4 border-marigold-deep bg-marigold p-5 font-display text-3xl text-night">
                  <Trophy className="size-10" aria-hidden />
                  {t('cup.champion', { name: name(champion.id) })}
                </p>
              )}
              {d.status === 'registration' && (
                <Card className="grid gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span dir="ltr" className="font-display text-3xl tracking-widest">
                      {d.code}
                    </span>
                    <CopyButton value={`${location.origin}/tournaments/${d.code}`} label={t('room.copyLink')} />
                  </div>
                  {d.mine ? (
                    <Button variant="secondary" className="justify-self-start" onClick={() => leave.mutate()}>
                      {t('cup.leave')}
                    </Button>
                  ) : d.entrant === 'team' ? (
                    <form
                      className="flex max-w-md flex-wrap items-end gap-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        join.mutate({ teamName });
                      }}
                    >
                      <div className="flex-1">
                        <TextField
                          label={t('cup.teamName')}
                          value={teamName}
                          maxLength={30}
                          onChange={(e) => setTeamName(e.target.value)}
                        />
                      </div>
                      <Button type="submit" disabled={teamName.trim().length < 2}>
                        {t('cup.newTeam')}
                      </Button>
                    </form>
                  ) : (
                    <Button className="justify-self-start" loading={join.isPending} onClick={() => join.mutate({})}>
                      {t('cup.join')}
                    </Button>
                  )}
                  <ul className="flex flex-wrap gap-2">
                    {d.entrants.map((e) => (
                      <li key={e.id} className="rounded-xl bg-sunken px-3 py-2">
                        <span className="font-semibold">{e.name}</span>
                        {d.entrant === 'team' && <span className="text-muted"> — {e.members.join('، ')}</span>}
                        {d.entrant === 'team' && !d.mine && (
                          <Button size="sm" variant="quiet" onClick={() => join.mutate({ entrantId: e.id })}>
                            {t('cup.joinTeam', { name: e.name })}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {d.owner && (
                    <Button
                      size="lg"
                      className="justify-self-start"
                      disabled={d.entrants.length < 2}
                      loading={start.isPending}
                      onClick={() => start.mutate()}
                    >
                      {t('cup.start')}
                    </Button>
                  )}
                </Card>
              )}
              {groups.length > 0 && (
                <div
                  className="flex gap-5 overflow-x-auto pb-3"
                  tabIndex={0}
                  role="region"
                  aria-label={t('cup.bracket')}
                >
                  {groups.map((g) => {
                    const [bracket, round] = g.split('|') as [Match['bracket'], string];
                    const list = d.matches.filter((m) => m.bracket === bracket && String(m.round) === round && !m.bye);
                    if (!list.length) return null;
                    return (
                      <section key={g} className="grid w-64 shrink-0 content-start gap-3">
                        <h2 className="text-xl">
                          {t(`cup.bracketName.${bracket}`)} · {t('cup.round', { round: n(Number(round)) })}
                        </h2>
                        {list.map((m) => (
                          <div key={m.id} className="rounded-2xl border-b-4 border-edge bg-surface p-3">
                            {m.slots.map((s, i) => (
                              <p
                                key={i}
                                className={cx(
                                  'flex items-center gap-2 rounded-lg px-2 py-1',
                                  s.entrant && s.entrant === m.winner && 'bg-pool font-semibold text-night',
                                )}
                              >
                                {s.entrant && s.entrant === m.winner && (
                                  <Trophy className="size-4" aria-label={t('results.won')} />
                                )}
                                <span className="truncate">{name(s.entrant)}</span>
                                <span className="ms-auto font-display text-lg">{m.score ? n(m.score[i]!) : ''}</span>
                              </p>
                            ))}
                            {m.playable && (
                              <div className="mt-2 flex flex-wrap gap-2">
                                {m.slots.some((s) => s.entrant === d.mine) && (
                                  <Button size="sm" loading={play.isPending} onClick={() => play.mutate(m.id)}>
                                    {t('cup.play')}
                                  </Button>
                                )}
                                {d.owner && (
                                  <Button size="sm" variant="quiet" onClick={() => setScoring(m)}>
                                    {t('cup.enterScore')}
                                  </Button>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </section>
                    );
                  })}
                </div>
              )}
              {d.standings.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-md text-start">
                    <caption className="mb-2 text-start font-display text-2xl">{t('cup.table')}</caption>
                    <thead>
                      <tr className="text-sm text-muted [&>th]:p-2 [&>th]:text-start">
                        {['rank', 'name', 'played', 'won', 'drawn', 'lost', 'points'].map((k) => (
                          <th key={k} scope="col">
                            {t(`cup.col.${k}`)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {d.standings.map((s) => (
                        <tr key={s.id} className="border-t-2 border-line [&>*]:p-2">
                          <td>{s.rank ? n(s.rank) : '–'}</td>
                          <th scope="row" className="text-start">
                            {name(s.id)}
                          </th>
                          <td>{n(s.played)}</td>
                          <td>{n(s.won)}</td>
                          <td>{n(s.drawn)}</td>
                          <td>{n(s.lost)}</td>
                          <td className="font-display text-xl">{n(s.points)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {d.status !== 'registration' && !d.matches.length && <EmptyState title={t('cup.noMatches')} />}
              {scoring && (
                <ScoreDialog
                  names={[name(scoring.slots[0].entrant), name(scoring.slots[1].entrant)]}
                  url={`${url}/matches/${scoring.id}/result`}
                  onClose={() => setScoring(null)}
                />
              )}
            </div>
          );
        }}
      </Async>
    </Page>
  );
}
function ScoreDialog({ names, url, onClose }: { names: [string, string]; url: string; onClose: () => void }) {
  const { t, n } = useT();
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const save = useSend(() => api('POST', url, { score }), { refresh: ['/api/tournaments'], onSuccess: onClose });
  return (
    <Dialog open onClose={onClose} title={t('cup.enterScore')} closeLabel={t('ui.close')}>
      <div className="grid gap-4">
        {names.map((name, i) => (
          <Stepper
            key={i}
            label={name}
            value={score[i]!}
            display={n(score[i]!)}
            min={0}
            max={9999}
            onChange={(v) => setScore(i === 0 ? [v, score[1]] : [score[0], v])}
            labels={{ less: t('ui.less'), more: t('ui.more') }}
          />
        ))}
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          {t('ui.save')}
        </Button>
      </div>
    </Dialog>
  );
}
