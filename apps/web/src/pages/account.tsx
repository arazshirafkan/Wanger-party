import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Award, Compass, Crown, HandHeart, Layers, Lock, Moon, Play, Trophy } from 'lucide-react';
import type { Avatar as AvatarId } from '@wanger/shared';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Choices,
  cx,
  Dialog,
  EmptyState,
  Switch,
  TextArea,
  TextField,
  useToast,
} from '@wanger/ui';
import { AccountGate, Async, ButtonLink, CopyButton, GameGrid, GuestTag, Page, Pager } from '../components/common.tsx';
import { CreateRoomButton } from '../components/create-room.tsx';
import { AvatarPicker } from '../components/guest.tsx';
import { useSetPrefs } from '../components/shell.tsx';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { usePrefs } from '../lib/prefs.ts';
import { queryClient, useCatalog, useConfig, useGet, useMe, useSend, type Me } from '../lib/queries.ts';
import { JoinForm } from './home.tsx';

interface HistoryRow {
  sessionId: string;
  gameId: string;
  score: number;
  rank: number;
  won: boolean;
  players: number;
  endedAt: string | null;
}
function HistoryList({ items }: { items: HistoryRow[] }) {
  const { t, n, date } = useT();
  const catalog = useCatalog();
  return (
    <ul className="grid gap-2">
      {items.map((h) => (
        <li key={h.sessionId}>
          <Link
            to={`/results/${h.sessionId}`}
            className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border-b-4 border-edge bg-surface px-4 py-3 hover:bg-sunken"
          >
            <span className="font-display text-xl">{catalog.game(h.gameId)?.name ?? t('game.removed')}</span>
            {h.won && (
              <Badge tone="good">
                <Trophy aria-hidden />
                {t('results.won')}
              </Badge>
            )}
            <span className="text-muted sm:ms-auto">
              {t('results.rankOf', { rank: n(h.rank), players: n(h.players) })} ·{' '}
              {t('results.points', { count: h.score })}
              {h.endedAt && ` · ${date(h.endedAt)}`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Pages that only make sense for a known person, guest or not. */
function Identified({ children }: { children: (me: Me) => React.ReactNode }) {
  const { t } = useT();
  const { me, loading } = useMe();
  if (me) return <>{children(me)}</>;
  if (loading) return null;
  return (
    <Page title={t('auth.signIn')} intro={t('auth.signInNeeded')}>
      <div className="flex flex-wrap gap-3">
        <ButtonLink to="/sign-in">{t('auth.signIn')}</ButtonLink>
        <ButtonLink to="/guest" variant="secondary">
          {t('auth.asGuest')}
        </ButtonLink>
      </div>
    </Page>
  );
}

export const Dashboard = () => <Identified>{(me) => <DashboardFor me={me} />}</Identified>;
function DashboardFor({ me }: { me: Me }) {
  const { t } = useT();
  const catalog = useCatalog();
  const config = useConfig();
  const rooms = useGet<{ items: { code: string; name: string; gameId: string | null }[] }>('/api/rooms/mine');
  const history = useGet<{ items: HistoryRow[] }>('/api/me/history?page=1');
  const favorites = catalog.games.filter((g) => me.favorites.includes(g.id));
  return (
    <Page title={t('dashboard.hello', { name: me.displayName })} wide actions={<CreateRoomButton />}>
      <div className="grid gap-10">
        {!me.isGuest && !me.emailVerified && config?.email && <VerifyNotice />}
        <div className="grid gap-5 md:grid-cols-2">
          <Card>
            <h2 className="mb-3 text-2xl">{t('home.haveCode')}</h2>
            <JoinForm />
          </Card>
          <Card>
            <h2 className="mb-3 text-2xl">{t('home.openRooms')}</h2>
            {rooms.data?.items.length ? (
              <ul className="flex flex-wrap gap-2">
                {rooms.data.items.map((r) => (
                  <li key={r.code}>
                    <ButtonLink to={`/room/${r.code}`} size="sm" variant="secondary">
                      <span dir="ltr">{r.code}</span> {r.name || catalog.game(r.gameId)?.name}
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{t('dashboard.noRooms')}</p>
            )}
          </Card>
        </div>
        <section>
          <h2 className="mb-4 text-3xl">{t('dashboard.favorites')}</h2>
          {favorites.length ? (
            <GameGrid games={favorites} />
          ) : (
            <p className="text-muted">{t('dashboard.noFavorites')}</p>
          )}
        </section>
        <section>
          <h2 className="mb-4 text-3xl">{t('dashboard.recent')}</h2>
          <Async query={history}>
            {({ items }) =>
              items.length ? (
                <HistoryList items={items.slice(0, 5)} />
              ) : (
                <p className="text-muted">{t('history.empty')}</p>
              )
            }
          </Async>
        </section>
      </div>
    </Page>
  );
}
function VerifyNotice() {
  const { t } = useT();
  const send = useSend(() => api('POST', '/api/auth/resend-verification'), { done: t('auth.verifySent') });
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-tile border-b-4 border-marigold-deep bg-marigold p-4 text-night">
      <p className="flex-1 font-medium">{t('auth.verifyNotice')}</p>
      <Button size="sm" variant="secondary" loading={send.isPending} onClick={() => send.mutate()}>
        {t('auth.resend')}
      </Button>
    </div>
  );
}

/** Everything playable, with favourites first. */
export const Library = () => <Identified>{(me) => <LibraryFor favorites={me.favorites} />}</Identified>;
function LibraryFor({ favorites }: { favorites: string[] }) {
  const { t } = useT();
  const catalog = useCatalog();
  return (
    <Page title={t('library.title')} intro={t('library.intro')} wide>
      <Async query={catalog}>
        {({ games }) => (
          <GameGrid
            games={[...games].sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)))}
          />
        )}
      </Async>
    </Page>
  );
}

export function HistoryPage() {
  const { t } = useT();
  const [page, setPage] = useState(1);
  const q = useGet<{ items: HistoryRow[]; total: number; pageSize: number }>(`/api/me/history?page=${page}`);
  return (
    <Identified>
      {() => (
        <Page title={t('nav.history')}>
          <Async query={q}>
            {(d) =>
              d.total ? (
                <>
                  <HistoryList items={d.items} />
                  <Pager {...d} page={page} onPage={setPage} />
                </>
              ) : (
                <EmptyState title={t('history.empty')} action={<CreateRoomButton />} />
              )
            }
          </Async>
        </Page>
      )}
    </Identified>
  );
}
export function PastResult() {
  const { t, n, date } = useT();
  const { id } = useParams();
  const catalog = useCatalog();
  const q = useGet<{
    gameId: string;
    endedAt: string | null;
    outcome: string | null;
    rounds: { round: number; scores: Record<string, number> }[];
    players: { seatId: string; name: string; score: number; rank: number; won: boolean; me: boolean }[];
  }>(`/api/me/history/${id}`);
  const game = catalog.game(q.data?.gameId);
  return (
    <Page
      title={game?.name ?? t('results.title')}
      intro={q.data?.endedAt ? date(q.data.endedAt, { dateStyle: 'long', timeStyle: 'short' }) : undefined}
      actions={game && <CreateRoomButton gameId={game.id} label={t('game.play')} />}
    >
      <Async query={q}>
        {(d) => (
          <div className="grid gap-5">
            {d.outcome && <p className="font-display text-2xl">{t(`outcome.${d.outcome}`)}</p>}
            <ol className="grid gap-2">
              {d.players.map((p) => (
                <li
                  key={p.seatId}
                  className={cx(
                    'flex items-center gap-4 rounded-2xl border-b-4 border-edge px-4 py-3',
                    p.won ? 'bg-pool text-night' : 'bg-surface',
                  )}
                >
                  <span className="w-8 font-display text-2xl">{n(p.rank)}</span>
                  <span className="font-semibold">
                    {p.name || t('results.deleted')} {p.me && <Badge>{t('ui.you')}</Badge>}
                  </span>
                  {p.won && <Trophy className="size-5" aria-label={t('results.won')} />}
                  <span className="ms-auto font-display text-2xl">{n(p.score)}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </Async>
    </Page>
  );
}

const ICONS = {
  play: Play,
  trophy: Trophy,
  stack: Layers,
  crown: Crown,
  compass: Compass,
  hands: HandHeart,
  moon: Moon,
};
export function Achievements() {
  const { t, date } = useT();
  const { me } = useMe();
  const q = useGet<{ items: { id: string; icon: string; earnedAt: string | null }[] }>(
    '/api/me/achievements',
    Boolean(me),
  );
  return (
    <Identified>
      {() => (
        <Page title={t('nav.achievements')}>
          <Async query={q}>
            {({ items }) => (
              <ul className="grid gap-3 sm:grid-cols-2">
                {items.map((a) => {
                  const Icon = a.earnedAt ? (ICONS[a.icon as keyof typeof ICONS] ?? Award) : Lock;
                  return (
                    <li
                      key={a.id}
                      className={cx(
                        'flex items-center gap-4 rounded-tile border-b-4 p-4',
                        a.earnedAt ? 'border-marigold-deep bg-marigold text-night' : 'border-edge bg-surface',
                      )}
                    >
                      <Icon className="size-9 shrink-0" aria-hidden />
                      <div>
                        <h2 className="text-xl">{t(`achievement.${a.id}.name`)}</h2>
                        <p>{t(`achievement.${a.id}.how`)}</p>
                        <p className="text-sm font-medium">
                          {a.earnedAt ? t('achievement.earned', { date: date(a.earnedAt) }) : t('achievement.locked')}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Async>
        </Page>
      )}
    </Identified>
  );
}

export const Profile = () => <Identified>{(me) => <ProfileFor key={me.id} me={me} />}</Identified>;
function ProfileFor({ me }: { me: Me }) {
  const { t, date } = useT();
  const [displayName, setName] = useState(me.displayName);
  const [bio, setBio] = useState(me.bio);
  const [avatar, setAvatar] = useState<AvatarId>(me.avatar);
  const save = useSend(() => api('PATCH', '/api/me/profile', { displayName, bio, avatar }), {
    refresh: ['/api/me'],
    done: t('ui.saved'),
  });
  return (
    <Page title={t('nav.profile')}>
      <div className="grid gap-5 md:grid-cols-[14rem_1fr]">
        <Card className="grid content-start justify-items-center gap-3 text-center">
          <Avatar id={avatar} size={120} />
          <p className="font-display text-2xl">{displayName}</p>
          {me.isGuest ? (
            <GuestTag />
          ) : (
            <p className="text-sm text-muted">{t('profile.since', { date: date(me.createdAt) })}</p>
          )}
          {!me.isGuest && (
            <div className="grid gap-1">
              <p className="text-sm text-muted">{t('friends.yourCode')}</p>
              <p dir="ltr" className="font-display text-xl tracking-widest">
                {me.friendCode}
              </p>
              <CopyButton value={me.friendCode} label={t('ui.copy')} />
            </div>
          )}
        </Card>
        <Card>
          <form
            className="grid gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <TextField
              label={t('profile.name')}
              value={displayName}
              maxLength={24}
              onChange={(e) => setName(e.target.value)}
              error={displayName.trim().length < 2 ? t('invalid.displayName') : null}
            />
            <TextArea
              label={t('profile.bio')}
              hint={t('profile.bioHint')}
              maxLength={160}
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
            <AvatarPicker value={avatar} onChange={setAvatar} />
            <Button type="submit" loading={save.isPending} className="justify-self-start">
              {t('ui.save')}
            </Button>
          </form>
        </Card>
      </div>
      {me.isGuest && (
        <div className="mt-5">
          <AccountGate>{null}</AccountGate>
        </div>
      )}
    </Page>
  );
}

/** "Chrome, Android" is enough to recognise a device; the full header is noise. */
export function deviceName(userAgent: string | null): string | null {
  const ua = userAgent ?? '';
  const find = (list: [RegExp, string][]) => list.find(([re]) => re.test(ua))?.[1];
  const browser = find([
    [/Edg/, 'Edge'],
    [/OPR|Opera/, 'Opera'],
    [/SamsungBrowser/, 'Samsung Internet'],
    [/Firefox|FxiOS/, 'Firefox'],
    [/Chrome|CriOS/, 'Chrome'],
    [/Safari/, 'Safari'],
  ]);
  const system = find([
    [/iPhone/, 'iPhone'],
    [/iPad/, 'iPad'],
    [/Android/, 'Android'],
    [/Windows/, 'Windows'],
    [/Mac OS/, 'Mac'],
    [/CrOS/, 'ChromeOS'],
    [/Linux/, 'Linux'],
  ]);
  return [browser, system].filter(Boolean).join(', ') || null;
}
export function Settings() {
  const { t } = useT();
  const prefs = usePrefs();
  const set = useSetPrefs();
  const { me } = useMe();
  const save = useSend((p: Partial<Me['preferences']>) => api('PATCH', '/api/me/preferences', p), {
    refresh: ['/api/me'],
  });
  return (
    <Page title={t('nav.settings')}>
      <div className="grid gap-5">
        <Card className="grid gap-5">
          <h2 className="text-2xl">{t('settings.display')}</h2>
          <Choices
            label={t('settings.language')}
            value={prefs.locale}
            onChange={(locale) => set({ locale })}
            options={[
              ['en', 'English'],
              ['fa', 'فارسی'],
            ]}
          />
          <Choices
            label={t('settings.theme')}
            value={prefs.theme}
            onChange={(theme) => set({ theme })}
            options={[
              ['system', t('settings.themeSystem')],
              ['light', t('settings.themeLight')],
              ['dark', t('settings.themeDark')],
            ]}
          />
          <Switch
            label={t('settings.motion')}
            hint={t('settings.motionHint')}
            checked={prefs.reducedMotion}
            onChange={(reducedMotion) => set({ reducedMotion })}
          />
          <Switch label={t('settings.sound')} checked={prefs.sound} onChange={(sound) => set({ sound })} />
          {/* iPhones and most computers cannot vibrate, so the switch would do nothing there. */}
          {typeof navigator.vibrate === 'function' && (
            <Switch
              label={t('settings.vibration')}
              checked={prefs.vibration}
              onChange={(vibration) => set({ vibration })}
            />
          )}
        </Card>
        {me && !me.isGuest && (
          <>
            <Card className="grid gap-4">
              <h2 className="text-2xl">{t('settings.safety')}</h2>
              <Switch
                label={t('settings.requests')}
                hint={t('settings.requestsHint')}
                checked={me.preferences.allowFriendRequests}
                onChange={(allowFriendRequests) => save.mutate({ allowFriendRequests })}
              />
              <Blocked />
            </Card>
            <Security me={me} />
          </>
        )}
        {me && <DeleteAccount me={me} />}
      </div>
    </Page>
  );
}
function Blocked() {
  const { t } = useT();
  const q = useGet<{ items: { id: string; name: string; avatar: string }[] }>('/api/blocks');
  const unblock = useSend((id: string) => api('DELETE', `/api/blocks/${id}`), { refresh: ['/api/blocks'] });
  return (
    <div>
      <h3 className="text-xl">{t('settings.blocked')}</h3>
      {q.data?.items.length ? (
        <ul className="mt-2 grid gap-2">
          {q.data.items.map((b) => (
            <li key={b.id} className="flex items-center gap-3">
              <Avatar id={b.avatar} size={36} />
              <span className="flex-1 font-medium">{b.name}</span>
              <Button size="sm" variant="secondary" onClick={() => unblock.mutate(b.id)}>
                {t('settings.unblock')}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">{t('settings.noBlocked')}</p>
      )}
    </div>
  );
}
function Security({ me }: { me: Me }) {
  const { t, date } = useT();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const sessions = useGet<{ items: { id: string; userAgent: string | null; lastUsedAt: string; current: boolean }[] }>(
    '/api/me/sessions',
  );
  const change = useSend(() => api('POST', '/api/me/password', { current, password }), {
    refresh: ['/api/me'],
    onSuccess: () => {
      setCurrent('');
      setPassword('');
      toast(t('settings.passwordChanged'));
    },
  });
  const end = useSend((id: string) => api('DELETE', `/api/me/sessions${id && `/${id}`}`), {
    refresh: ['/api/me/sessions'],
  });
  return (
    <Card className="grid gap-5">
      <h2 className="text-2xl">{t('settings.security')}</h2>
      <p>
        {t('auth.email')}: <bdi dir="ltr">{me.email}</bdi>{' '}
        <Badge tone={me.emailVerified ? 'good' : 'warn'}>
          {t(me.emailVerified ? 'settings.verified' : 'settings.unverified')}
        </Badge>
      </p>
      <form
        className="grid max-w-md gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          change.mutate();
        }}
      >
        {me.providers.includes('password') && (
          <TextField
            label={t('settings.currentPassword')}
            type="password"
            autoComplete="current-password"
            dir="ltr"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        )}
        <TextField
          label={t('auth.newPassword')}
          hint={t('auth.passwordHint')}
          type="password"
          autoComplete="new-password"
          dir="ltr"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" variant="secondary" loading={change.isPending} className="justify-self-start">
          {t('auth.savePassword')}
        </Button>
      </form>
      <div>
        <h3 className="mb-2 text-xl">{t('settings.devices')}</h3>
        <ul className="grid gap-2">
          {sessions.data?.items.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-sunken px-3 py-2">
              <span className="min-w-0 flex-1">
                <bdi className="block truncate">{deviceName(s.userAgent) ?? t('settings.unknownDevice')}</bdi>
                <span className="text-sm text-muted">
                  {date(s.lastUsedAt, { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
              </span>
              {s.current ? (
                <Badge tone="info">{t('settings.thisDevice')}</Badge>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => end.mutate(s.id)}>
                  {t('auth.signOut')}
                </Button>
              )}
            </li>
          ))}
        </ul>
        {(sessions.data?.items.length ?? 0) > 1 && (
          <Button size="sm" variant="danger" className="mt-3" onClick={() => end.mutate('')}>
            {t('settings.signOutOthers')}
          </Button>
        )}
      </div>
    </Card>
  );
}
function DeleteAccount({ me }: { me: Me }) {
  const { t } = useT();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const remove = useSend(() => api('DELETE', '/api/me', { password }), {
    onSuccess: () => {
      queryClient.clear();
      void navigate('/');
    },
  });
  return (
    <Card className="grid justify-items-start gap-3">
      <h2 className="text-2xl">{t('settings.delete')}</h2>
      <p className="max-w-prose text-muted">{t('settings.deleteHint')}</p>
      <Button variant="danger" onClick={() => setOpen(true)}>
        {t('settings.delete')}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('settings.deleteConfirm')} closeLabel={t('ui.close')}>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            remove.mutate();
          }}
        >
          <p>{t('settings.deleteHint')}</p>
          {me.providers.includes('password') && (
            <TextField
              label={t('auth.password')}
              type="password"
              autoComplete="current-password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          <Button type="submit" variant="danger" loading={remove.isPending}>
            {t('settings.deleteForever')}
          </Button>
        </form>
      </Dialog>
    </Card>
  );
}
