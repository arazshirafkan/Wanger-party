import { useState, type FormEvent, type ReactNode } from 'react';
import { NavLink, useParams } from 'react-router';
import {
  CATEGORY_IDS,
  CONTENT_KINDS,
  hasPermission,
  LOCALES,
  ROLES,
  type ContentKind,
  type ContentStatus,
  type Locale,
  type Permission,
  type Role,
} from '@wanger/shared';
import { Badge, Button, Card, Checkbox, cx, Dialog, Select, Spinner, Switch, TextArea, TextField } from '@wanger/ui';
import { Async, Page, Pager } from '../components/common.tsx';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { useCatalog, useGet, useMe, useSend } from '../lib/queries.ts';
import NotFound from './not-found.tsx';

const SECTIONS: [string, Permission, () => ReactNode][] = [
  ['overview', 'health.read', () => <Overview />],
  ['reports', 'reports.manage', () => <Reports />],
  ['users', 'users.read', () => <Users />],
  ['rooms', 'rooms.monitor', () => <Rooms />],
  ['games', 'content.read', () => <Games />],
  ['categories', 'content.read', () => <Categories />],
  ['questions', 'content.read', () => <Packs />],
  ['flags', 'health.read', () => <Flags />],
  ['audit', 'audit.read', () => <Audit />],
];

/** Hiding links is a courtesy. The server checks permission on every request. */
export function Admin() {
  const { t } = useT();
  const { me, loading } = useMe();
  const { section = 'overview' } = useParams();
  if (loading) return <Spinner label={t('ui.loading')} />;
  const allowed = SECTIONS.filter(([, p]) => me && hasPermission(me.role, p));
  const current = allowed.find(([id]) => id === section);
  if (!current) return <NotFound />;
  return (
    <Page title={t(`admin.${section}`)} wide>
      <nav aria-label={t('nav.admin')} className="mb-6 flex flex-wrap gap-1">
        {allowed.map(([id]) => (
          <NavLink
            key={id}
            to={`/admin/${id}`}
            aria-current={id === section ? 'page' : undefined}
            className={cx(
              'inline-flex min-h-11 items-center rounded-xl px-3.5 font-semibold',
              id === section ? 'bg-ink text-bg' : 'hover:bg-sunken',
            )}
          >
            {t(`admin.${id}`)}
          </NavLink>
        ))}
      </nav>
      {current[2]()}
    </Page>
  );
}
const useCan = (p: Permission) => {
  const { me } = useMe();
  return Boolean(me && hasPermission(me.role, p));
};
const Table = ({ label, head, children }: { label: string; head: string[]; children: ReactNode }) => (
  <div className="overflow-x-auto rounded-tile bg-surface" tabIndex={0} role="region" aria-label={label}>
    <table className="w-full min-w-3xl text-start [&_td]:p-3 [&_th]:p-3 [&_th]:text-start [&_tr+tr]:border-t-2 [&_tr+tr]:border-line">
      <thead className="text-sm text-muted">
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);
interface Paged<T> {
  items: T[];
  total: number;
  pageSize: number;
}

interface OverviewData {
  live: Record<string, number>;
  databaseMs: number;
  actionMs: { p50: number; p95: number; p99: number };
  uptimeSeconds: number;
  memoryMb: number;
  accounts: number;
  guests: number;
  activeToday: number;
  openReports: number;
  retention: { eligible: number; returned: number };
  averageGameSeconds: number | null;
  popular: { categoryId: string; n: number }[];
  cohorts: { day: number; eligible: number; returned: number }[];
  activity: { day: string; people: number }[];
  perGame: { gameId: string; started: number; completed: number; seconds: number | null }[];
  daily: { day: string; metric: string; dimension: string; count: number; total: number }[];
}
function Overview() {
  const { t, n, clock, date } = useT();
  const catalog = useCatalog();
  const q = useGet<OverviewData>('/api/admin/overview', true, 10_000);
  return (
    <Async query={q}>
      {(d) => {
        const sum = (metric: string) => d.daily.filter((x) => x.metric === metric).reduce((s, x) => s + x.count, 0);
        const closed = d.daily.filter((x) => x.metric === 'room_closed');
        const roomMinutes = closed.length
          ? Math.round(closed.reduce((s, x) => s + x.total, 0) / closed.reduce((s, x) => s + x.count, 0))
          : null;
        const busiest = Math.max(1, ...d.activity.map((x) => x.people));
        const pct = (a: number, b: number) => (b ? n(a / b, { style: 'percent' }) : '–');
        const facts: [string, string][] = [
          ...Object.entries(d.live).map(([k, v]) => [t(`admin.live.${k}`), n(v)] as [string, string]),
          [t('admin.activeToday'), n(d.activeToday)],
          [t('admin.accounts'), n(d.accounts)],
          [t('admin.guests'), n(d.guests)],
          [t('admin.openReports'), n(d.openReports)],
          [t('admin.retention'), pct(d.retention.returned, d.retention.eligible)],
          [t('admin.completion'), pct(sum('game_completed'), sum('game_started'))],
          [t('admin.gameLength'), d.averageGameSeconds === null ? '–' : clock(Math.round(d.averageGameSeconds))],
          [t('admin.roomLength'), roomMinutes === null ? '–' : t('game.minutes', { count: roomMinutes })],
          [t('admin.reconnects'), n(sum('reconnected'))],
          [t('admin.errors'), n(sum('error'))],
          [t('admin.databaseMs'), n(d.databaseMs)],
          [t('admin.actionMs'), `${n(d.actionMs.p50)} / ${n(d.actionMs.p95)} / ${n(d.actionMs.p99)}`],
          [t('admin.memory'), n(d.memoryMb)],
          [t('admin.uptime'), n(Math.round(d.uptimeSeconds / 360) / 10)],
        ];
        const max = Math.max(1, ...d.popular.map((p) => p.n));
        return (
          <div className="grid gap-8">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {facts.map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-surface p-4">
                  <dt className="text-sm text-muted">{k}</dt>
                  <dd className="font-display text-3xl">{v}</dd>
                </div>
              ))}
            </dl>
            <section>
              <h2 className="mb-1 text-2xl">{t('admin.comeBack')}</h2>
              <p className="mb-3 text-sm text-muted">{t('admin.comeBackHint')}</p>
              <dl className="grid grid-cols-3 gap-3 sm:max-w-xl">
                {[1, 7, 30].map((day) => {
                  const c = d.cohorts.find((x) => x.day === day);
                  return (
                    <div key={day} className="rounded-2xl bg-surface p-4">
                      <dt className="text-sm text-muted">{t('admin.afterDays', { count: day })}</dt>
                      <dd className="font-display text-3xl">{pct(c?.returned ?? 0, c?.eligible ?? 0)}</dd>
                      <dd className="text-sm text-muted">
                        {t('admin.ofPeople', { back: n(c?.returned ?? 0), total: n(c?.eligible ?? 0) })}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
            <section>
              <h2 className="mb-3 text-2xl">{t('admin.peoplePerDay')}</h2>
              <ol className="grid max-w-xl gap-1">
                {d.activity.map((x) => (
                  <li key={x.day} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3">
                    <span>{date(x.day, { month: 'short', day: 'numeric' })}</span>
                    <span className="h-5 rounded-md bg-sky" style={{ width: `${(x.people / busiest) * 100}%` }} />
                    <span>{n(x.people)}</span>
                  </li>
                ))}
              </ol>
            </section>
            {d.perGame.length > 0 && (
              <section>
                <h2 className="mb-3 text-2xl">{t('admin.perGame')}</h2>
                <Table
                  label={t('admin.perGame')}
                  head={[t('cup.game'), t('admin.started'), t('admin.completion'), t('admin.gameLength')]}
                >
                  {d.perGame.map((g) => (
                    <tr key={g.gameId}>
                      <td>{catalog.game(g.gameId)?.name ?? g.gameId}</td>
                      <td>{n(g.started)}</td>
                      <td>{pct(g.completed, g.started)}</td>
                      <td>{g.seconds === null ? '–' : clock(g.seconds)}</td>
                    </tr>
                  ))}
                </Table>
              </section>
            )}
            <section>
              <h2 className="mb-3 text-2xl">{t('admin.popular')}</h2>
              {d.popular.length ? (
                <ul className="grid gap-2">
                  {d.popular.map((p) => (
                    <li key={p.categoryId} className="grid grid-cols-[12rem_1fr_3rem] items-center gap-3">
                      <span className="truncate">{catalog.category(p.categoryId)?.name ?? p.categoryId}</span>
                      <span className="h-5 rounded-md bg-pool" style={{ width: `${(p.n / max) * 100}%` }} />
                      <span>{n(p.n)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">{t('admin.noGames')}</p>
              )}
              <p className="mt-3 text-sm text-muted">{t('admin.privacyNote')}</p>
            </section>
          </div>
        );
      }}
    </Async>
  );
}

interface Report {
  id: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
  targetUserId: string | null;
  targetName: string | null;
  roomCode: string | null;
}
function Reports() {
  const { t, date } = useT();
  const [status, setStatus] = useState('open');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<{ id: string; name: string; reportId?: string } | null>(null);
  const q = useGet<Paged<Report>>(`/api/admin/reports?status=${status}&page=${page}`);
  const update = useSend(
    (v: { id: string; status: string }) => api('PATCH', `/api/admin/reports/${v.id}`, { status: v.status }),
    { refresh: ['/api/admin/'] },
  );
  return (
    <div className="grid gap-4">
      <div className="max-w-60">
        <Select
          label={t('admin.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={['open', 'resolved', 'dismissed'].map((s) => [s, t(`admin.report.${s}`)])}
        />
      </div>
      <Async query={q}>
        {(d) =>
          d.items.length ? (
            <ul className="grid gap-3">
              {d.items.map((r) => (
                <li key={r.id}>
                  <Card className="grid gap-2">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge tone={r.reason === 'child-safety' ? 'bad' : 'warn'}>{t(`report.${r.reason}`)}</Badge>
                      <span className="font-semibold">{r.targetName ?? t('admin.noTarget')}</span>
                      {r.roomCode && <bdi dir="ltr">{r.roomCode}</bdi>}
                      <span className="text-sm text-muted sm:ms-auto">
                        {date(r.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}
                      </span>
                    </p>
                    {r.details && <p dir="auto">{r.details}</p>}
                    <div className="flex flex-wrap gap-2">
                      {r.targetUserId && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => setTarget({ id: r.targetUserId!, name: r.targetName ?? '', reportId: r.id })}
                        >
                          {t('admin.moderate')}
                        </Button>
                      )}
                      {(['resolved', 'dismissed', 'open'] as const)
                        .filter((s) => s !== r.status)
                        .map((s) => (
                          <Button
                            key={s}
                            size="sm"
                            variant="secondary"
                            onClick={() => update.mutate({ id: r.id, status: s })}
                          >
                            {t(`admin.report.set.${s}`)}
                          </Button>
                        ))}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">{t('admin.nothing')}</p>
          )
        }
      </Async>
      {q.data && <Pager {...q.data} page={page} onPage={setPage} />}
      {target && <Moderate target={target} onClose={() => setTarget(null)} />}
    </div>
  );
}
function Moderate({
  target,
  onClose,
}: {
  target: { id: string; name: string; reportId?: string };
  onClose: () => void;
}) {
  const { t } = useT();
  const [action, setAction] = useState('warn');
  const [days, setDays] = useState('7');
  const [reason, setReason] = useState('');
  const send = useSend(
    () =>
      api('POST', `/api/admin/users/${target.id}/moderate`, {
        action,
        days: Number(days),
        reason,
        ...(target.reportId && { reportId: target.reportId }),
      }),
    { refresh: ['/api/admin/'], done: t('ui.saved'), onSuccess: onClose },
  );
  return (
    <Dialog open onClose={onClose} title={t('admin.moderateName', { name: target.name })} closeLabel={t('ui.close')}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate();
        }}
      >
        <Select
          label={t('admin.action')}
          value={action}
          onChange={(e) => setAction(e.target.value)}
          options={['warn', 'suspend', 'unsuspend'].map((a) => [a, t(`admin.do.${a}`)])}
        />
        {action === 'suspend' && (
          <TextField
            label={t('admin.days')}
            type="number"
            min={1}
            max={3650}
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        )}
        <TextArea
          label={t('admin.reason')}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <Button type="submit" loading={send.isPending} disabled={reason.trim().length < 3}>
          {t('admin.apply')}
        </Button>
      </form>
    </Dialog>
  );
}

function Users() {
  const { t, date } = useT();
  const { me } = useMe();
  const canRole = useCan('users.role');
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('member');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);
  const q = useGet<
    Paged<{
      id: string;
      role: Role;
      email: string | null;
      name: string;
      suspendedUntil: string | null;
      createdAt: string;
      lastSeenAt: string;
    }>
  >(`/api/admin/users?page=${page}&status=${status}&q=${encodeURIComponent(search)}`);
  const role = useSend(
    (v: { id: string; role: string }) => api('PUT', `/api/admin/users/${v.id}/role`, { role: v.role }),
    { refresh: ['/api/admin/users'], done: t('ui.saved') },
  );
  return (
    <div className="grid gap-4">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          setPage(1);
          setSearch(draft);
        }}
      >
        <TextField type="search" label={t('filter.search')} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <Select
          label={t('admin.kind')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[
            ['member', t('admin.accounts')],
            ['guest', t('admin.guests')],
          ]}
        />
        <Button type="submit" variant="secondary">
          {t('filter.search')}
        </Button>
      </form>
      <Async query={q}>
        {(d) => (
          <Table
            label={t('admin.users')}
            head={[t('results.player'), t('auth.email'), t('admin.role'), t('admin.lastSeen'), t('ui.actions')]}
          >
            {d.items.map((u) => (
              <tr key={u.id}>
                <th scope="row">
                  {u.name}{' '}
                  {u.suspendedUntil && new Date(u.suspendedUntil) > new Date() && (
                    <Badge tone="bad">{t('admin.suspendedUntil', { date: date(u.suspendedUntil) })}</Badge>
                  )}
                </th>
                <td>
                  <bdi dir="ltr">{u.email}</bdi>
                </td>
                <td>
                  {canRole && u.id !== me?.id && status === 'member' ? (
                    <Select
                      label={t('admin.roleOf', { name: u.name })}
                      hideLabel
                      value={u.role}
                      onChange={(e) => role.mutate({ id: u.id, role: e.target.value })}
                      options={ROLES.map((r) => [r, t(`admin.roles.${r}`)])}
                    />
                  ) : (
                    t(`admin.roles.${u.role}`)
                  )}
                </td>
                <td>{date(u.lastSeenAt)}</td>
                <td>
                  {u.id !== me?.id && (
                    <Button size="sm" variant="danger" onClick={() => setTarget(u)}>
                      {t('admin.moderate')}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Async>
      {q.data && <Pager {...q.data} page={page} onPage={setPage} />}
      {target && <Moderate target={target} onClose={() => setTarget(null)} />}
    </div>
  );
}

function Rooms() {
  const { t, n } = useT();
  const q = useGet<{
    items: {
      code: string;
      name: string;
      visibility: string;
      gameId: string | null;
      status: string;
      seats: number;
      connections: number;
    }[];
  }>('/api/admin/rooms', true, 5000);
  const close = useSend((code: string) => api('DELETE', `/api/admin/rooms/${code}`), { refresh: ['/api/admin/rooms'] });
  return (
    <Async query={q}>
      {({ items }) =>
        items.length ? (
          <Table
            label={t('admin.rooms')}
            head={[
              t('room.code'),
              t('room.name'),
              t('cup.game'),
              t('admin.status'),
              t('admin.seats'),
              t('admin.connections'),
              t('ui.actions'),
            ]}
          >
            {items.map((r) => (
              <tr key={r.code}>
                <th scope="row" dir="ltr">
                  {r.code}
                </th>
                <td>{r.name || '–'}</td>
                <td>{r.gameId ?? '–'}</td>
                <td>
                  {t(`status.${r.status}`)} · {t(`room.${r.visibility}`)}
                </td>
                <td>{n(r.seats)}</td>
                <td>{n(r.connections)}</td>
                <td>
                  <Button size="sm" variant="danger" onClick={() => close.mutate(r.code)}>
                    {t('admin.closeRoom')}
                  </Button>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-muted">{t('admin.nothing')}</p>
        )
      }
    </Async>
  );
}

interface CatalogData {
  categories: {
    id: string;
    name: Record<Locale, string>;
    description: Record<Locale, string>;
    visible: boolean;
    sortOrder: number;
  }[];
  games: {
    id: string;
    categoryId: string;
    status: ContentStatus;
    featured: boolean;
    sortOrder: number;
    implemented: boolean;
    localizations: { locale: Locale; name: string; tagline: string; rules: string[]; scoring: string }[];
  }[];
}
const NEXT: Record<ContentStatus, ContentStatus[]> = {
  draft: ['review', 'archived'],
  review: ['published', 'draft'],
  published: ['archived', 'draft'],
  archived: ['draft'],
};
const STATUS_TONE = { draft: 'neutral', review: 'warn', published: 'good', archived: 'bad' } as const;
function StatusButtons({ status, onSet }: { status: ContentStatus; onSet: (s: ContentStatus) => void }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-2">
      {NEXT[status].map((s) => (
        <Button key={s} size="sm" variant="secondary" onClick={() => onSet(s)}>
          {t(`admin.content.to.${s}`)}
        </Button>
      ))}
    </div>
  );
}
function Games() {
  const { t, locale } = useT();
  const can = useCan('content.write');
  const q = useGet<CatalogData>('/api/admin/catalog');
  const [editing, setEditing] = useState<CatalogData['games'][number] | null>(null);
  const [adding, setAdding] = useState(false);
  const patch = useSend((v: { id: string; body: object }) => api('PATCH', `/api/admin/games/${v.id}`, v.body), {
    refresh: ['/api/admin/catalog', 'catalog'],
    done: t('ui.saved'),
  });
  return (
    <div className="grid gap-4">
      {can && (
        <Button className="justify-self-start" variant="secondary" onClick={() => setAdding(true)}>
          {t('admin.addGame')}
        </Button>
      )}
      <Async query={q}>
        {({ games }) => (
          <Table
            label={t('admin.games')}
            head={[t('cup.game'), t('filter.category'), t('admin.status'), t('admin.featured'), t('ui.actions')]}
          >
            {games.map((g) => (
              <tr key={g.id}>
                <th scope="row">
                  {g.localizations.find((l) => l.locale === locale)?.name ?? g.id}
                  {!g.implemented && (
                    <>
                      {' '}
                      <Badge tone="warn">{t('admin.notBuilt')}</Badge>
                    </>
                  )}
                </th>
                <td>{g.categoryId}</td>
                <td>
                  <Badge tone={STATUS_TONE[g.status]}>{t(`admin.content.${g.status}`)}</Badge>
                </td>
                <td>
                  <Checkbox
                    label={<span className="sr-only">{t('admin.featured')}</span>}
                    checked={g.featured}
                    disabled={!can}
                    onChange={(e) => patch.mutate({ id: g.id, body: { featured: e.target.checked } })}
                  />
                </td>
                <td>
                  {can && (
                    <div className="flex flex-wrap gap-2">
                      <StatusButtons
                        status={g.status}
                        onSet={(status) => patch.mutate({ id: g.id, body: { status } })}
                      />
                      <Button size="sm" variant="quiet" onClick={() => setEditing(g)}>
                        {t('ui.edit')}
                      </Button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Async>
      {editing && <EditGame key={editing.id} game={editing} onClose={() => setEditing(null)} />}
      {adding && <AddGame onClose={() => setAdding(false)} />}
    </div>
  );
}
function EditGame({ game, onClose }: { game: CatalogData['games'][number]; onClose: () => void }) {
  const { t } = useT();
  const [locale, setLocale] = useState<Locale>('en');
  const [copy, setCopy] = useState(game.localizations);
  const current = copy.find((c) => c.locale === locale)!;
  const set = (patch: Partial<typeof current>) =>
    setCopy(copy.map((c) => (c.locale === locale ? { ...c, ...patch } : c)));
  const save = useSend(
    () =>
      api('PATCH', `/api/admin/games/${game.id}`, {
        localization: {
          locale,
          name: current.name,
          tagline: current.tagline,
          rules: current.rules.map((r) => r.trim()).filter(Boolean),
          scoring: current.scoring,
        },
      }),
    { refresh: ['/api/admin/catalog', 'catalog'], done: t('ui.saved') },
  );
  const dir = locale === 'fa' ? 'rtl' : 'ltr';
  return (
    <Dialog open onClose={onClose} title={game.id} closeLabel={t('ui.close')}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Select
          label={t('settings.language')}
          value={locale}
          onChange={(e) => setLocale(e.target.value as Locale)}
          options={[
            ['en', 'English'],
            ['fa', 'فارسی'],
          ]}
        />
        <TextField
          label={t('admin.name')}
          dir={dir}
          maxLength={60}
          value={current.name}
          onChange={(e) => set({ name: e.target.value })}
        />
        <TextField
          label={t('admin.tagline')}
          dir={dir}
          maxLength={160}
          value={current.tagline}
          onChange={(e) => set({ tagline: e.target.value })}
        />
        <TextArea
          label={t('game.howTo')}
          hint={t('admin.onePerLine')}
          dir={dir}
          rows={6}
          value={current.rules.join('\n')}
          onChange={(e) => set({ rules: e.target.value.split('\n') })}
        />
        <TextArea
          label={t('game.scoring')}
          dir={dir}
          maxLength={400}
          value={current.scoring}
          onChange={(e) => set({ scoring: e.target.value })}
        />
        <Button type="submit" loading={save.isPending}>
          {t('ui.save')}
        </Button>
      </form>
    </Dialog>
  );
}
function AddGame({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const [id, setId] = useState('');
  const [categoryId, setCategory] = useState<string>(CATEGORY_IDS[0]);
  const [en, setEn] = useState('');
  const [fa, setFa] = useState('');
  const save = useSend(() => api('POST', '/api/admin/games', { id, categoryId, name: { en, fa } }), {
    refresh: ['/api/admin/catalog'],
    onSuccess: onClose,
  });
  return (
    <Dialog open onClose={onClose} title={t('admin.addGame')} closeLabel={t('ui.close')}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <p className="text-muted">{t('admin.addGameHint')}</p>
        <TextField
          label={t('admin.id')}
          hint={t('admin.idHint')}
          dir="ltr"
          value={id}
          onChange={(e) => setId(e.target.value)}
        />
        <Select
          label={t('filter.category')}
          value={categoryId}
          onChange={(e) => setCategory(e.target.value)}
          options={CATEGORY_IDS.map((c) => [c, c])}
        />
        <TextField
          label={`${t('admin.name')} (English)`}
          dir="ltr"
          value={en}
          onChange={(e) => setEn(e.target.value)}
        />
        <TextField label={`${t('admin.name')} (فارسی)`} dir="rtl" value={fa} onChange={(e) => setFa(e.target.value)} />
        <Button type="submit" loading={save.isPending} disabled={!id || !en || !fa}>
          {t('ui.save')}
        </Button>
      </form>
    </Dialog>
  );
}

function Categories() {
  const { t } = useT();
  const can = useCan('content.write');
  const q = useGet<CatalogData>('/api/admin/catalog');
  return (
    <div className="grid gap-4">
      <p className="text-muted">{t('admin.categoriesHint')}</p>
      <Async query={q}>
        {({ categories }) => (
          <ul className="grid gap-4 lg:grid-cols-2">
            {categories.map((c) => (
              <li key={c.id}>
                <CategoryForm category={c} can={can} />
              </li>
            ))}
          </ul>
        )}
      </Async>
    </div>
  );
}
function CategoryForm({ category, can }: { category: CatalogData['categories'][number]; can: boolean }) {
  const { t } = useT();
  const [c, setC] = useState(category);
  const save = useSend(
    () =>
      api('PATCH', `/api/admin/categories/${c.id}`, {
        name: c.name,
        description: c.description,
        visible: c.visible,
        sortOrder: c.sortOrder,
      }),
    { refresh: ['/api/admin/catalog', 'catalog'], done: t('ui.saved') },
  );
  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <fieldset disabled={!can} className="grid gap-3">
          <legend className="font-display text-xl" dir="ltr">
            {c.id}
          </legend>
          {LOCALES.map((l) => (
            <div key={l} className="grid gap-3 sm:grid-cols-2">
              <TextField
                label={`${t('admin.name')} (${l})`}
                dir={l === 'fa' ? 'rtl' : 'ltr'}
                value={c.name[l]}
                onChange={(e) => setC({ ...c, name: { ...c.name, [l]: e.target.value } })}
              />
              <TextField
                label={`${t('admin.description')} (${l})`}
                dir={l === 'fa' ? 'rtl' : 'ltr'}
                value={c.description[l]}
                onChange={(e) => setC({ ...c, description: { ...c.description, [l]: e.target.value } })}
              />
            </div>
          ))}
          <div className="flex flex-wrap items-end gap-4">
            <TextField
              label={t('admin.order')}
              type="number"
              min={0}
              max={999}
              value={c.sortOrder}
              onChange={(e) => setC({ ...c, sortOrder: Number(e.target.value) })}
            />
            <Checkbox
              label={t('admin.visible')}
              checked={c.visible}
              onChange={(e) => setC({ ...c, visible: e.target.checked })}
            />
            {can && (
              <Button type="submit" size="sm" loading={save.isPending}>
                {t('ui.save')}
              </Button>
            )}
          </div>
        </fieldset>
      </form>
    </Card>
  );
}

interface Pack {
  id: string;
  slug: string;
  kind: ContentKind;
  locale: Locale;
  name: string;
  minAge: number;
  status: ContentStatus;
  questions: number;
}
function Packs() {
  const { id } = useParams();
  const { t, n } = useT();
  const can = useCan('content.write');
  const q = useGet<{ items: Pack[] }>('/api/admin/packs');
  const [adding, setAdding] = useState(false);
  const patch = useSend(
    (v: { id: string; status: ContentStatus }) => api('PATCH', `/api/admin/packs/${v.id}`, { status: v.status }),
    { refresh: ['/api/admin/packs'], done: t('ui.saved') },
  );
  const open = q.data?.items.find((p) => p.id === id);
  if (id && open) return <Questions pack={open} can={can} />;
  return (
    <div className="grid gap-4">
      {can && (
        <Button className="justify-self-start" variant="secondary" onClick={() => setAdding(true)}>
          {t('admin.addPack')}
        </Button>
      )}
      <Async query={q}>
        {({ items }) => (
          <Table
            label={t('admin.questions')}
            head={[
              t('admin.name'),
              t('admin.kind'),
              t('settings.language'),
              t('admin.items'),
              t('admin.status'),
              t('ui.actions'),
            ]}
          >
            {items.map((p) => (
              <tr key={p.id}>
                <th scope="row">
                  <NavLink to={`/admin/questions/${p.id}`} className="text-link underline">
                    {p.name}
                  </NavLink>
                </th>
                <td>{t(`admin.packKind.${p.kind}`)}</td>
                <td>{p.locale === 'fa' ? 'فارسی' : 'English'}</td>
                <td>{n(p.questions)}</td>
                <td>
                  <Badge tone={STATUS_TONE[p.status]}>{t(`admin.content.${p.status}`)}</Badge>
                </td>
                <td>
                  {can && <StatusButtons status={p.status} onSet={(status) => patch.mutate({ id: p.id, status })} />}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Async>
      {adding && <AddPack onClose={() => setAdding(false)} />}
    </div>
  );
}
function AddPack({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<string>('trivia');
  const [locale, setLocale] = useState('en');
  const [minAge, setAge] = useState('6');
  const save = useSend(() => api('POST', '/api/admin/packs', { name, kind, locale, minAge: Number(minAge) }), {
    refresh: ['/api/admin/packs'],
    onSuccess: onClose,
  });
  return (
    <Dialog open onClose={onClose} title={t('admin.addPack')} closeLabel={t('ui.close')}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <TextField label={t('admin.name')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <Select
          label={t('admin.kind')}
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          options={CONTENT_KINDS.map((k) => [k, t(`admin.packKind.${k}`)])}
        />
        <Select
          label={t('settings.language')}
          value={locale}
          onChange={(e) => setLocale(e.target.value)}
          options={[
            ['en', 'English'],
            ['fa', 'فارسی'],
          ]}
        />
        <TextField
          label={t('filter.age')}
          type="number"
          min={4}
          max={18}
          value={minAge}
          onChange={(e) => setAge(e.target.value)}
        />
        <Button type="submit" loading={save.isPending} disabled={!name.trim()}>
          {t('ui.save')}
        </Button>
      </form>
    </Dialog>
  );
}
function Questions({ pack, can }: { pack: Pack; can: boolean }) {
  const { t } = useT();
  const [page, setPage] = useState(1);
  const url = `/api/admin/packs/${pack.id}/questions`;
  const q = useGet<
    Paged<{ id: string; category: string; difficulty: number; text: string; answers: string[]; options: string[] }>
  >(`${url}?page=${page}`);
  const refresh = ['/api/admin/packs'];
  const remove = useSend((id: string) => api('DELETE', `/api/admin/questions/${id}`), { refresh });
  const empty = { text: '', category: 'general', difficulty: '1', answers: '', options: '', explanation: '' };
  const [f, setF] = useState(empty);
  const lines = (s: string) =>
    s
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  const add = useSend(
    () =>
      api('POST', url, {
        ...f,
        difficulty: Number(f.difficulty),
        answers: lines(f.answers),
        options: lines(f.options),
      }),
    { refresh, done: t('ui.saved'), onSuccess: () => setF(empty) },
  );
  const dir = pack.locale === 'fa' ? 'rtl' : 'ltr';
  const field = (k: keyof typeof empty) => ({
    value: f[k],
    onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }),
  });
  return (
    <div className="grid gap-5">
      <NavLink to="/admin/questions" className="text-link underline">
        {t('admin.backToPacks')}
      </NavLink>
      <h2 className="text-3xl">{pack.name}</h2>
      {can && (
        <Card>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate();
            }}
          >
            <div className="sm:col-span-2">
              <TextField label={t('admin.text')} dir={dir} maxLength={300} {...field('text')} />
            </div>
            <TextField label={t('admin.topic')} hint={t('admin.idHint')} dir="ltr" {...field('category')} />
            <Select
              label={t('field.difficulty')}
              {...field('difficulty')}
              options={[
                ['1', t('option.easy')],
                ['2', t('option.medium')],
                ['3', t('option.hard')],
              ]}
            />
            <TextArea label={t('admin.answers')} hint={t('admin.answersHint')} dir={dir} {...field('answers')} />
            <TextArea label={t('admin.options')} hint={t('admin.onePerLine')} dir={dir} {...field('options')} />
            <div className="sm:col-span-2">
              <TextField label={t('admin.explanation')} dir={dir} maxLength={400} {...field('explanation')} />
            </div>
            <Button type="submit" loading={add.isPending} disabled={!f.text.trim()}>
              {t('admin.addQuestion')}
            </Button>
          </form>
        </Card>
      )}
      <Async query={q}>
        {(d) => (
          <>
            <ul className="grid gap-2">
              {d.items.map((i) => (
                <li key={i.id} className="flex items-start gap-3 rounded-2xl bg-surface p-3">
                  <div dir={dir} className="min-w-0 flex-1">
                    <p className="font-semibold">{i.text}</p>
                    <p className="text-sm text-muted">
                      {[i.category, ...(i.options.length ? i.options : i.answers)].join(' · ')}
                    </p>
                  </div>
                  {can && (
                    <Button size="sm" variant="danger" onClick={() => remove.mutate(i.id)}>
                      {t('ui.delete')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <Pager {...d} page={page} onPage={setPage} />
          </>
        )}
      </Async>
    </div>
  );
}

function Flags() {
  const { t } = useT();
  const can = useCan('flags.manage');
  const q = useGet<{ items: { key: string; enabled: boolean }[] }>('/api/admin/flags');
  const set = useSend(
    (v: { key: string; enabled: boolean }) => api('PUT', `/api/admin/flags/${v.key}`, { enabled: v.enabled }),
    { refresh: ['/api/admin/flags', '/api/config'], done: t('ui.saved') },
  );
  return (
    <Async query={q}>
      {({ items }) => (
        <Card className="grid max-w-xl gap-3">
          {items.map((f) => (
            <Switch
              key={f.key}
              label={t(`admin.flag.${f.key}`)}
              checked={f.enabled}
              disabled={!can}
              onChange={(enabled) => set.mutate({ key: f.key, enabled })}
            />
          ))}
        </Card>
      )}
    </Async>
  );
}
function Audit() {
  const { t, date } = useT();
  const [page, setPage] = useState(1);
  const q = useGet<
    Paged<{ id: number; action: string; target: string; details: object; createdAt: string; actor: string | null }>
  >(`/api/admin/audit?page=${page}`);
  return (
    <Async query={q}>
      {(d) => (
        <>
          <Table
            label={t('admin.audit')}
            head={[t('admin.when'), t('admin.who'), t('admin.action'), t('admin.target'), t('admin.details')]}
          >
            {d.items.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap">{date(a.createdAt, { dateStyle: 'short', timeStyle: 'medium' })}</td>
                <td>{a.actor ?? '–'}</td>
                <td dir="ltr">{a.action}</td>
                <td dir="ltr" className="max-w-48 truncate">
                  {a.target}
                </td>
                <td dir="ltr" className="text-sm">
                  {JSON.stringify(a.details)}
                </td>
              </tr>
            ))}
          </Table>
          <Pager {...d} page={page} onPage={setPage} />
        </>
      )}
    </Async>
  );
}
