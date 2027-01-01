import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Ban, Check, Crown, UserMinus, UserPlus, X } from 'lucide-react';
import { Avatar, Badge, Button, Card, Choices, EmptyState, IconButton, TextField } from '@wanger/ui';
import { AccountGate, Async, ButtonLink, CopyButton, Page } from '../components/common.tsx';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { useCatalog, useConfig, useGet, useMe, useSend, type Person, type RoomCard } from '../lib/queries.ts';
import { CreateRoomButton } from '../components/create-room.tsx';
import { JoinForm } from './home.tsx';

const Row = ({ p, children }: { p: Person; children?: React.ReactNode }) => (
  <li className="flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-3 py-2">
    <Avatar id={p.avatar} size={40} />
    <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
    {children}
  </li>
);

export function Friends() {
  const { t } = useT();
  return (
    <Page title={t('nav.friends')} intro={t('friends.intro')}>
      <AccountGate>
        <FriendsBody />
      </AccountGate>
    </Page>
  );
}
function FriendsBody() {
  const { t } = useT();
  const { me } = useMe();
  const q = useGet<{ friends: Person[]; incoming: Person[]; outgoing: Person[] }>('/api/friends');
  const recent = useGet<{ items: Person[] }>('/api/recent-players');
  const groups = useGet<{ items: { id: string; name: string; kind: string; members: number }[] }>('/api/groups');
  const [code, setCode] = useState('');
  const refresh = ['/api/friends', '/api/recent-players', '/api/blocks'];
  const add = useSend((body: object) => api('POST', '/api/friends', body), {
    refresh,
    done: t('friends.sent'),
    onSuccess: () => setCode(''),
  });
  const accept = useSend((id: string) => api('POST', `/api/friends/${id}/accept`), { refresh });
  const remove = useSend((id: string) => api('DELETE', `/api/friends/${id}`), { refresh });
  const block = useSend((userId: string) => api('POST', '/api/blocks', { userId }), {
    refresh,
    done: t('friends.blocked'),
  });
  const known = new Set(
    [...(q.data?.friends ?? []), ...(q.data?.incoming ?? []), ...(q.data?.outgoing ?? [])].map((p) => p.id),
  );
  const met = recent.data?.items.filter((p) => !known.has(p.id)) ?? [];
  return (
    <div className="grid gap-8">
      <Card className="grid gap-5 sm:grid-cols-2">
        <div className="grid content-start justify-items-start gap-2">
          <h2 className="text-xl">{t('friends.yourCode')}</h2>
          <p dir="ltr" className="font-display text-3xl tracking-widest">
            {me!.friendCode}
          </p>
          <CopyButton value={me!.friendCode} label={t('ui.copy')} />
        </div>
        <form
          className="grid content-start gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate({ code });
          }}
        >
          <TextField
            label={t('friends.addByCode')}
            dir="ltr"
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <Button type="submit" loading={add.isPending} disabled={code.trim().length < 6}>
            {t('friends.add')}
          </Button>
        </form>
      </Card>
      <Async query={q}>
        {(d) => (
          <>
            {d.incoming.length > 0 && (
              <section>
                <h2 className="mb-3 text-2xl">{t('friends.incoming')}</h2>
                <ul className="grid gap-2">
                  {d.incoming.map((p) => (
                    <Row key={p.id} p={p}>
                      <IconButton label={t('friends.accept', { name: p.name })} onClick={() => accept.mutate(p.id)}>
                        <Check />
                      </IconButton>
                      <IconButton label={t('friends.decline', { name: p.name })} onClick={() => remove.mutate(p.id)}>
                        <X />
                      </IconButton>
                      <IconButton label={t('friends.block', { name: p.name })} onClick={() => block.mutate(p.id)}>
                        <Ban />
                      </IconButton>
                    </Row>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h2 className="mb-3 text-2xl">{t('nav.friends')}</h2>
              {d.friends.length || d.outgoing.length ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {d.friends.map((p) => (
                    <Row key={p.id} p={p}>
                      <IconButton label={t('friends.remove', { name: p.name })} onClick={() => remove.mutate(p.id)}>
                        <UserMinus />
                      </IconButton>
                      <IconButton label={t('friends.block', { name: p.name })} onClick={() => block.mutate(p.id)}>
                        <Ban />
                      </IconButton>
                    </Row>
                  ))}
                  {d.outgoing.map((p) => (
                    <Row key={p.id} p={p}>
                      <Badge>{t('friends.pending')}</Badge>
                      <IconButton label={t('friends.cancel', { name: p.name })} onClick={() => remove.mutate(p.id)}>
                        <X />
                      </IconButton>
                    </Row>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">{t('friends.none')}</p>
              )}
            </section>
          </>
        )}
      </Async>
      {met.length > 0 && (
        <section>
          <h2 className="mb-3 text-2xl">{t('friends.recent')}</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {met.map((p) => (
              <Row key={p.id} p={p}>
                <IconButton label={t('friends.addName', { name: p.name })} onClick={() => add.mutate({ userId: p.id })}>
                  <UserPlus />
                </IconButton>
                <IconButton label={t('friends.block', { name: p.name })} onClick={() => block.mutate(p.id)}>
                  <Ban />
                </IconButton>
              </Row>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2 className="mb-3 text-2xl">{t('groups.title')}</h2>
        <p className="mb-3 text-muted">{t('groups.intro')}</p>
        <ul className="mb-4 grid gap-2 sm:grid-cols-2">
          {groups.data?.items.map((g) => (
            <li key={g.id}>
              <Link
                to={`/groups/${g.id}`}
                className="flex min-h-14 items-center gap-3 rounded-2xl border-b-4 border-edge bg-surface px-4 hover:bg-sunken"
              >
                <span className="font-display text-xl">{g.name}</span>
                <span className="ms-auto text-muted">{t('groups.members', { count: g.members })}</span>
              </Link>
            </li>
          ))}
        </ul>
        <GroupForms />
      </section>
    </div>
  );
}
function GroupForms() {
  const { t } = useT();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'friends' | 'family' | 'class'>('friends');
  const [code, setCode] = useState('');
  const open = ({ id }: { id: string }) => void navigate(`/groups/${id}`);
  const create = useSend(() => api<{ id: string }>('POST', '/api/groups', { name, kind }), {
    refresh: ['/api/groups'],
    onSuccess: open,
  });
  const join = useSend(() => api<{ id: string }>('POST', '/api/groups/join', { code }), {
    refresh: ['/api/groups'],
    onSuccess: open,
  });
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <h3 className="text-xl">{t('groups.create')}</h3>
          <TextField label={t('groups.name')} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          <Choices
            label={t('groups.kind')}
            value={kind}
            onChange={setKind}
            options={[
              ['friends', t('groups.friends')],
              ['family', t('groups.family')],
              ['class', t('groups.class')],
            ]}
          />
          <Button type="submit" loading={create.isPending} disabled={name.trim().length < 2}>
            {t('groups.create')}
          </Button>
        </form>
      </Card>
      <Card>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            join.mutate();
          }}
        >
          <h3 className="text-xl">{t('groups.join')}</h3>
          <TextField
            label={t('groups.code')}
            dir="ltr"
            value={code}
            maxLength={10}
            autoComplete="off"
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <Button type="submit" variant="secondary" loading={join.isPending} disabled={code.length !== 10}>
            {t('groups.join')}
          </Button>
        </form>
      </Card>
    </div>
  );
}

export function GroupPage() {
  const { t, n } = useT();
  const { id } = useParams();
  const { me } = useMe();
  const navigate = useNavigate();
  const [days, setDays] = useState<'7' | '30' | '365'>('30');
  const q = useGet<{
    id: string;
    name: string;
    joinCode: string;
    owner: boolean;
    members: (Person & { played: number; won: number })[];
  }>(`/api/groups/${id}?days=${days}`);
  const remove = useSend((userId: string) => api('DELETE', `/api/groups/${id}/members/${userId}`), {
    refresh: ['/api/groups'],
    onSuccess: (_r, userId) => userId === me?.id && void navigate('/friends'),
  });
  return (
    <Page title={q.data?.name ?? t('groups.title')}>
      <AccountGate>
        <Async query={q}>
          {(g) => (
            <div className="grid gap-5">
              <Card className="flex flex-wrap items-center gap-4">
                <div>
                  <p className="text-sm text-muted">{t('groups.code')}</p>
                  <p dir="ltr" className="font-display text-2xl tracking-widest">
                    {g.joinCode}
                  </p>
                </div>
                <CopyButton value={g.joinCode} label={t('ui.copy')} />
              </Card>
              <Choices
                label={t('groups.period')}
                value={days}
                onChange={setDays}
                options={[
                  ['7', t('groups.week')],
                  ['30', t('groups.month')],
                  ['365', t('groups.year')],
                ]}
              />
              <div className="overflow-x-auto">
                <table className="w-full min-w-96 border-separate border-spacing-y-2 text-start">
                  <caption className="sr-only">{t('groups.leaderboard')}</caption>
                  <thead>
                    <tr className="text-sm text-muted [&>th]:px-3 [&>th]:text-start">
                      <th scope="col">{t('results.player')}</th>
                      <th scope="col">{t('groups.won')}</th>
                      <th scope="col">{t('groups.played')}</th>
                      <th scope="col">
                        <span className="sr-only">{t('ui.actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.members.map((m, i) => (
                      <tr key={m.id} className="bg-surface [&>td]:px-3 [&>td]:py-2 [&>th]:px-3">
                        <th scope="row" className="rounded-s-2xl text-start">
                          <span className="flex items-center gap-3">
                            <Avatar id={m.avatar} size={36} />
                            {m.name}
                            {i === 0 && m.won > 0 && <Crown className="size-5" aria-label={t('groups.leader')} />}
                          </span>
                        </th>
                        <td className="font-display text-xl">{n(m.won)}</td>
                        <td>{n(m.played)}</td>
                        <td className="rounded-e-2xl text-end">
                          {(g.owner || m.id === me?.id) && (
                            <Button size="sm" variant="quiet" onClick={() => remove.mutate(m.id)}>
                              {m.id !== me?.id
                                ? t('groups.remove')
                                : g.owner
                                  ? t('groups.dissolve')
                                  : t('groups.leave')}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-sm text-muted">{t('groups.note')}</p>
            </div>
          )}
        </Async>
      </AccountGate>
    </Page>
  );
}

export function Invitations() {
  const { t, date } = useT();
  const navigate = useNavigate();
  const catalog = useCatalog();
  const { me } = useMe();
  const q = useGet<{
    items: { id: string; code: string; gameId: string | null; from: string; avatar: string; createdAt: string }[];
  }>('/api/invitations', Boolean(me), 15_000);
  const decline = useSend((id: string) => api('DELETE', `/api/invitations/${id}`), { refresh: ['/api/invitations'] });
  return (
    <Page title={t('nav.invitations')} intro={t('invites.intro')}>
      <AccountGate>
        <Async query={q}>
          {({ items }) =>
            items.length ? (
              <ul className="grid gap-3">
                {items.map((i) => (
                  <li
                    key={i.id}
                    className="flex flex-wrap items-center gap-3 rounded-tile border-b-4 border-edge bg-surface p-4"
                  >
                    <Avatar id={i.avatar} />
                    <p className="min-w-48 flex-1">
                      <span className="font-semibold">
                        {t('invites.from', { name: i.from, game: catalog.game(i.gameId)?.name ?? t('room.noGame') })}
                      </span>
                      <br />
                      <span className="text-sm text-muted">
                        {date(i.createdAt, { timeStyle: 'short', dateStyle: 'medium' })}
                      </span>
                    </p>
                    <Button size="sm" onClick={() => void navigate(`/room/${i.code}`, { state: { join: true } })}>
                      {t('room.join')}
                    </Button>
                    <Button size="sm" variant="quiet" onClick={() => decline.mutate(i.id)}>
                      {t('invites.decline')}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t('invites.none')} action={<ButtonLink to="/friends">{t('nav.friends')}</ButtonLink>}>
                {t('invites.noneHint')}
              </EmptyState>
            )
          }
        </Async>
      </AccountGate>
    </Page>
  );
}

export function PublicRooms() {
  const { t, n } = useT();
  const catalog = useCatalog();
  const config = useConfig();
  const q = useGet<{ items: RoomCard[] }>('/api/rooms/public', true, 10_000);
  return (
    <Page title={t('rooms.title')} intro={t('rooms.intro')} actions={<CreateRoomButton />}>
      <div className="mb-6">
        <JoinForm compact />
      </div>
      {config && !config.publicRooms ? (
        <p>{t('error.FEATURE_DISABLED')}</p>
      ) : (
        <Async query={q}>
          {({ items }) =>
            items.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {items.map((r) => (
                  <li key={r.code} className="grid gap-2 rounded-tile border-b-4 border-edge bg-surface p-4">
                    <h2 className="text-2xl">{r.name || catalog.game(r.gameId)?.name || t('room.unnamed')}</h2>
                    <p className="text-muted">
                      {[
                        catalog.game(r.gameId)?.name ?? t('room.noGame'),
                        t('room.seats', { used: n(r.players), capacity: n(r.capacity) }),
                        r.locale === 'fa' ? 'فارسی' : 'English',
                        t(r.playing ? 'rooms.playing' : 'rooms.waiting'),
                      ].join(' · ')}
                    </p>
                    <ButtonLink to={`/room/${r.code}`} size="sm" className="justify-self-start">
                      {t(r.playing ? 'rooms.watch' : 'room.join')}
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t('rooms.none')} action={<CreateRoomButton />}>
                {t('rooms.noneHint')}
              </EmptyState>
            )
          }
        </Async>
      )}
    </Page>
  );
}
