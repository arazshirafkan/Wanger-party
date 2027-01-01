import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Check,
  Crown,
  Flag,
  Lock,
  LogOut,
  MoreVertical,
  Plus,
  Share2,
  Shuffle,
  Smartphone,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { AVATARS, ROOM_LIMITS, type Avatar as AvatarId, type RoomSeat } from '@wanger/shared';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Choices,
  cx,
  Dialog,
  Drawer,
  Menu,
  menuItemClass,
  Select,
  Stepper,
  Switch,
  TextArea,
  TextField,
  useToast,
} from '@wanger/ui';
import { CopyButton } from '../components/common.tsx';
import { ConfigForm } from '../components/config-form.tsx';
import { GameCover } from '../components/covers.tsx';
import { AvatarPicker } from '../components/guest.tsx';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { queryClient, useCatalog, useConfig, useGet, useMe, useSend, type Person } from '../lib/queries.ts';
import { TEAM_TILE, type RoomProps } from './commands.ts';

export function Lobby({ room, isHost, commands }: RoomProps) {
  const { t, n } = useT();
  const { run, busy } = commands;
  const navigate = useNavigate();
  const catalog = useCatalog();
  const game = catalog.game(room.gameId);
  const [dialog, setDialog] = useState<'game' | 'settings' | 'seat' | 'rules' | 'invite' | null>(null);
  const [reporting, setReporting] = useState<RoomSeat | null>(null);
  const mine = room.seats.find((s) => s.isPrimary && room.mySeats.includes(s.id));
  const waiting = room.seats.filter((s) => s.connected && !s.ready);
  const counted = room.seats.filter((s) => s.connected || s.ready).length;
  const short = game ? game.minPlayers - counted : 0;
  const teams =
    Boolean(game) &&
    !room.tournamentMatchId &&
    (game!.teams === 'required' || (game!.teams === 'optional' && room.config.teamPlay === true));
  const party = room.party;
  const fixedGame = Boolean(room.tournamentMatchId || (party && !party.finished));
  const leave = async () => {
    if (!(await run({ type: 'leave' }))) return;
    queryClient.removeQueries({ queryKey: [`/api/rooms/${room.code}`] });
    void queryClient.invalidateQueries({ queryKey: ['/api/rooms/mine'] });
    void navigate('/');
  };
  const invite = () => {
    const url = `${location.origin}/room/${room.code}`;
    if (navigator.share)
      void navigator.share({ title: 'Wanger Party', text: t('room.shareText'), url }).catch(() => undefined);
    else setDialog('invite');
  };
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <h1 className="sr-only">{room.name || t('room.title', { code: room.code })}</h1>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="grid content-start gap-5">
          <section className="rounded-tile border-b-6 border-pool-deep bg-pool p-5 text-night">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{room.name || t('room.code')}</p>
                <p dir="ltr" className="font-display text-5xl tracking-[0.15em]" data-testid="room-code">
                  {room.code}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-ink">
                <Button variant="secondary" onClick={invite}>
                  <Share2 className="size-5" aria-hidden />
                  {t('room.invite')}
                </Button>
              </div>
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
              {t(`room.${room.visibility}`)}
              {room.locked && (
                <span className="inline-flex items-center gap-1">
                  <Lock className="size-4" aria-hidden /> {t('room.locked')}
                </span>
              )}
              <span>{t('room.contentIn', { language: room.locale === 'fa' ? 'فارسی' : 'English' })}</span>
            </p>
          </section>
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-2xl">
                {t('room.people')}{' '}
                <span className="text-muted">
                  {t('room.seats', { used: n(room.seats.length), capacity: n(room.capacity) })}
                </span>
              </h2>
              {teams && isHost && (
                <Menu
                  label={t('room.shuffle')}
                  trigger={
                    <>
                      <Shuffle className="size-5" aria-hidden />
                      {t('room.shuffle')}
                    </>
                  }
                >
                  {[2, 3, 4].map((count) => (
                    <button
                      key={count}
                      type="button"
                      className={menuItemClass}
                      onClick={() => void run({ type: 'shuffle-teams', count })}
                    >
                      {t('room.teamCount', { count })}
                    </button>
                  ))}
                </Menu>
              )}
            </div>
            <ul className="grid gap-2" aria-label={t('room.people')}>
              {room.seats.map((s) => (
                <SeatRow
                  key={s.id}
                  seat={s}
                  mine={room.mySeats.includes(s.id)}
                  isHost={isHost}
                  teams={teams}
                  room={room}
                  run={run}
                  onReport={() => setReporting(s)}
                />
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              {room.seats.length < room.capacity &&
                room.mySeats.length < ROOM_LIMITS.maxSeatsPerDevice &&
                !room.tournamentMatchId && (
                  <Button variant="secondary" size="sm" onClick={() => setDialog('seat')}>
                    <Smartphone className="size-5" aria-hidden />
                    {t('room.addSeat')}
                  </Button>
                )}
              <FriendInvite code={room.code} />
            </div>
          </section>
        </div>

        <div className="grid content-start gap-5">
          {party && <PartyBar room={room} isHost={isHost} commands={commands} />}
          <section className="overflow-hidden rounded-tile border-b-4 border-edge bg-surface">
            {game ? (
              <>
                <GameCover id={game.id} className="h-44 w-full sm:h-56" />
                <div className="grid gap-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-3xl">{game.name}</h2>
                      <p className="text-muted">{game.tagline}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="quiet" size="sm" onClick={() => setDialog('rules')}>
                        {t('game.howTo')}
                      </Button>
                      {isHost && !fixedGame && (
                        <Button variant="secondary" size="sm" onClick={() => setDialog('game')}>
                          {t('room.changeGame')}
                        </Button>
                      )}
                    </div>
                  </div>
                  <details className="group" open={isHost}>
                    <summary className="min-h-11 content-center font-display text-xl">{t('room.gameSettings')}</summary>
                    <div className="pt-2">
                      <ConfigForm
                        gameId={game.id}
                        fields={game.fields}
                        value={room.config}
                        disabled={!isHost}
                        onChange={(config) => void run({ type: 'configure', config })}
                      />
                    </div>
                  </details>
                </div>
              </>
            ) : (
              <div className="grid justify-items-start gap-3 p-6">
                <h2 className="text-3xl">{t('room.pickGame')}</h2>
                <p className="text-muted">{t(isHost ? 'room.pickGameHost' : 'room.pickGameGuest')}</p>
                {isHost && !party && (
                  <Button size="lg" onClick={() => setDialog('game')}>
                    {t('room.chooseGame')}
                  </Button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
      <div className="sticky bottom-3 z-10 mt-6 grid gap-2 rounded-tile border-2 border-line bg-bg p-3 shadow-float lg:ms-auto lg:w-[51%]">
        {isHost ? (
          <>
            <p role="status" className="px-1 font-medium">
              {!game
                ? t('room.noGame')
                : short > 0
                  ? t('room.needMore', { count: short })
                  : waiting.length
                    ? t('room.waitingFor', { count: waiting.length })
                    : t('room.allReady')}
            </p>
            <div className="flex gap-2">
              <Button
                size="lg"
                className="flex-1"
                loading={busy === 'start'}
                disabled={!game || short > 0 || waiting.length > 0}
                onClick={() => void run({ type: 'start' })}
              >
                {t('room.start')}
              </Button>
              <Button variant="secondary" size="lg" onClick={() => setDialog('settings')}>
                {t('room.settings')}
              </Button>
            </div>
          </>
        ) : (
          <Button
            size="lg"
            variant={mine?.ready ? 'secondary' : 'primary'}
            aria-pressed={mine?.ready}
            loading={busy === 'ready'}
            onClick={() => void run({ type: 'ready', ready: !mine?.ready })}
          >
            {mine?.ready && <Check className="size-6" aria-hidden />}
            {t(mine?.ready ? 'room.youAreReady' : 'room.ready')}
          </Button>
        )}
        <Button variant="quiet" size="sm" onClick={() => void leave()}>
          <LogOut className="size-5 rtl:-scale-x-100" aria-hidden />
          {t('room.leave')}
        </Button>
      </div>

      <Dialog
        open={dialog === 'invite'}
        onClose={() => setDialog(null)}
        title={t('room.invite')}
        closeLabel={t('ui.close')}
      >
        <div className="grid gap-4">
          <p>{t('room.inviteHint')}</p>
          <p dir="ltr" className="rounded-xl bg-sunken p-3 break-all">{`${location.origin}/room/${room.code}`}</p>
          <div className="flex flex-wrap gap-2">
            <CopyButton value={`${location.origin}/room/${room.code}`} label={t('room.copyLink')} />
            <CopyButton value={room.code} label={t('room.copyCode')} />
          </div>
        </div>
      </Dialog>
      <Dialog
        open={dialog === 'rules'}
        onClose={() => setDialog(null)}
        title={game?.name ?? ''}
        closeLabel={t('ui.close')}
      >
        <ol className="list-decimal space-y-2 ps-6">
          {game?.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
        <h3 className="mt-4 mb-1 text-xl">{t('game.scoring')}</h3>
        <p>{game?.scoring}</p>
      </Dialog>
      <GamePicker
        open={dialog === 'game'}
        players={room.seats.length}
        onClose={() => setDialog(null)}
        onPick={(gameId) => {
          setDialog(null);
          void run({ type: 'select-game', gameId });
        }}
      />
      <Drawer
        open={dialog === 'settings'}
        onClose={() => setDialog(null)}
        title={t('room.settings')}
        closeLabel={t('ui.close')}
      >
        <RoomSettings room={room} run={run} />
      </Drawer>
      <AddSeat
        open={dialog === 'seat'}
        onClose={() => setDialog(null)}
        onAdd={async (name, avatar) => {
          if (await run({ type: 'add-seat', name, avatar })) setDialog(null);
        }}
        taken={room.seats.length}
      />
      {reporting && <ReportDialog roomCode={room.code} seat={reporting} onClose={() => setReporting(null)} />}
    </div>
  );
}

type Run = RoomProps['commands']['run'];
function SeatRow({
  seat: s,
  mine,
  isHost,
  teams,
  room,
  run,
  onReport,
}: {
  seat: RoomSeat;
  mine: boolean;
  isHost: boolean;
  teams: boolean;
  room: RoomProps['room'];
  run: Run;
  onReport: () => void;
}) {
  const { t, n } = useT();
  const { me } = useMe();
  const social = useSend(
    (path: '/api/friends' | '/api/blocks') => api('POST', path, { roomCode: room.code, seatId: s.id }),
    { refresh: ['/api/friends', '/api/blocks'], done: t('ui.done') },
  );
  const used = Math.max(2, ...room.seats.map((x) => (x.team ?? -1) + 1));
  return (
    <li
      data-testid="seat"
      className={cx(
        'flex min-h-16 flex-wrap items-center gap-3 rounded-2xl border-b-4 px-3 py-2',
        teams && s.team !== null ? `${TEAM_TILE[s.team]} text-night` : 'border-edge bg-surface',
      )}
    >
      <Avatar id={s.avatar} className={s.connected ? undefined : 'opacity-40'} />
      <div className="grid min-w-0 flex-1">
        <span className="truncate font-semibold">{s.name}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-sm">
          {s.isHost && s.isPrimary && (
            <span className="inline-flex items-center gap-1">
              <Crown className="size-4" aria-hidden />
              {t('room.host')}
            </span>
          )}
          {mine && <span>{s.isPrimary ? t('ui.you') : t('room.thisDevice')}</span>}
          {!s.connected && (
            <span className="inline-flex items-center gap-1">
              <WifiOff className="size-4" aria-hidden />
              {t('room.away')}
            </span>
          )}
          {teams && s.team !== null && <span>{t('room.team', { team: n(s.team + 1) })}</span>}
        </span>
      </div>
      {s.ready ? (
        <Badge tone={teams && s.team !== null ? 'neutral' : 'good'}>
          <Check aria-hidden />
          <span className={cx(teams && 'sr-only sm:not-sr-only')}>{t('room.isReady')}</span>
        </Badge>
      ) : (
        <Badge>{t('room.notReady')}</Badge>
      )}
      {teams && (isHost || mine) && (
        <div className="w-24 sm:w-28">
          <Select
            label={t('room.teamOf', { name: s.name })}
            hideLabel
            value={s.team ?? ''}
            onChange={(e) =>
              void run({
                type: 'set-team',
                playerId: s.id,
                team: e.target.value === '' ? null : Number(e.target.value),
              })
            }
            options={[
              ['', '–'],
              ...Array.from(
                { length: Math.min(ROOM_LIMITS.maxTeams, used + 1) },
                (_, i) => [String(i), t('room.team', { team: n(i + 1) })] as const,
              ),
            ]}
          />
        </div>
      )}
      {(!mine || !s.isPrimary) && (
        <Menu label={t('room.optionsFor', { name: s.name })} trigger={<MoreVertical className="size-5" aria-hidden />}>
          {mine && (
            <button
              type="button"
              className={menuItemClass}
              onClick={() => void run({ type: 'remove-seat', playerId: s.id })}
            >
              {t('room.removeSeat')}
            </button>
          )}
          {!mine && isHost && s.isPrimary && s.connected && (
            <button
              type="button"
              className={menuItemClass}
              onClick={() => void run({ type: 'transfer-host', playerId: s.id })}
            >
              {t('room.makeHost')}
            </button>
          )}
          {!mine && isHost && (
            <button type="button" className={menuItemClass} onClick={() => void run({ type: 'kick', playerId: s.id })}>
              {t('room.kick')}
            </button>
          )}
          {!mine && me && !me.isGuest && s.isPrimary && (
            <button type="button" className={menuItemClass} onClick={() => social.mutate('/api/friends')}>
              {t('friends.add')}
            </button>
          )}
          {!mine && (
            <button type="button" className={menuItemClass} onClick={() => social.mutate('/api/blocks')}>
              {t('room.block')}
            </button>
          )}
          {!mine && (
            <button type="button" className={menuItemClass} onClick={onReport}>
              <Flag aria-hidden />
              {t('report.title')}
            </button>
          )}
        </Menu>
      )}
    </li>
  );
}

function ReportDialog({ roomCode, seat, onClose }: { roomCode: string; seat: RoomSeat; onClose: () => void }) {
  const { t } = useT();
  const [reason, setReason] = useState('harassment');
  const [details, setDetails] = useState('');
  const send = useSend(() => api('POST', '/api/reports', { roomCode, seatId: seat.id, reason, details }), {
    done: t('report.sent'),
    onSuccess: onClose,
  });
  return (
    <Dialog open onClose={onClose} title={t('report.name', { name: seat.name })} closeLabel={t('ui.close')}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate();
        }}
      >
        <Select
          label={t('report.reason')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          options={(['harassment', 'inappropriate-text', 'cheating', 'child-safety', 'spam', 'other'] as const).map(
            (r) => [r, t(`report.${r}`)],
          )}
        />
        <TextArea
          label={t('report.details')}
          maxLength={1000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
        <Button type="submit" loading={send.isPending}>
          {t('report.send')}
        </Button>
      </form>
    </Dialog>
  );
}

function FriendInvite({ code }: { code: string }) {
  const { t } = useT();
  const { me } = useMe();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const q = useGet<{ friends: Person[] }>('/api/friends', open && Boolean(me && !me.isGuest));
  const send = useSend((userId: string) => api('POST', `/api/rooms/${code}/invitations`, { userId }), {
    onSuccess: () => toast(t('invites.sent')),
  });
  if (!me || me.isGuest) return null;
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <UserPlus className="size-5" aria-hidden />
        {t('room.inviteFriend')}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('room.inviteFriend')} closeLabel={t('ui.close')}>
        {q.data?.friends.length ? (
          <ul className="grid gap-2">
            {q.data.friends.map((f) => (
              <li key={f.id} className="flex items-center gap-3">
                <Avatar id={f.avatar} size={40} />
                <span className="flex-1 font-semibold">{f.name}</span>
                <Button size="sm" onClick={() => send.mutate(f.id)}>
                  {t('room.invite')}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('friends.none')}</p>
        )}
      </Dialog>
    </>
  );
}

function GamePicker({
  open,
  players,
  onClose,
  onPick,
}: {
  open: boolean;
  players: number;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const { t, n } = useT();
  const catalog = useCatalog();
  return (
    <Dialog open={open} onClose={onClose} title={t('room.chooseGame')} closeLabel={t('ui.close')}>
      <ul className="grid gap-2">
        {catalog.games.map((g) => (
          <li key={g.id}>
            <button
              type="button"
              onClick={() => onPick(g.id)}
              className="flex w-full items-center gap-3 rounded-2xl p-2 text-start hover:bg-sunken"
            >
              <GameCover id={g.id} className="h-16 w-24 shrink-0 rounded-xl" />
              <span className="grid min-w-0">
                <span className="font-display text-xl">{g.name}</span>
                <span className="text-sm text-muted">
                  {t('game.players', { min: n(g.minPlayers), max: n(g.maxPlayers) })}
                  {g.maxPlayers < players && ` · ${t('room.tooMany')}`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function RoomSettings({ room, run }: { room: RoomProps['room']; run: Run }) {
  const { t, n } = useT();
  const config = useConfig();
  const [name, setName] = useState(room.name);
  return (
    <div className="grid gap-5">
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run({ type: 'settings', name });
        }}
      >
        <div className="flex-1">
          <TextField label={t('room.name')} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" variant="secondary">
          {t('ui.save')}
        </Button>
      </form>
      <Stepper
        label={t('room.capacity')}
        value={room.capacity}
        display={n(room.capacity)}
        min={Math.max(ROOM_LIMITS.minCapacity, room.seats.length)}
        max={ROOM_LIMITS.maxCapacity}
        onChange={(capacity) => void run({ type: 'settings', capacity })}
        labels={{ less: t('ui.less'), more: t('ui.more') }}
      />
      <Switch
        label={t('room.lock')}
        hint={t('room.lockHint')}
        checked={room.locked}
        onChange={(locked) => void run({ type: 'settings', locked })}
      />
      {config?.publicRooms && !room.tournamentMatchId && (
        <Switch
          label={t('room.listPublic')}
          hint={t('room.listPublicHint')}
          checked={room.visibility === 'public'}
          onChange={(on) => void run({ type: 'settings', visibility: on ? 'public' : 'private' })}
        />
      )}
      <Choices
        label={t('room.contentLanguage')}
        value={room.locale}
        onChange={(locale) => void run({ type: 'settings', locale })}
        options={[
          ['en', 'English'],
          ['fa', 'فارسی'],
        ]}
      />
      <p className="text-sm text-muted">{t('room.contentLanguageHint')}</p>
    </div>
  );
}

function AddSeat({
  open,
  onClose,
  onAdd,
  taken,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (name: string, avatar: AvatarId) => Promise<void>;
  taken: number;
}) {
  const { t } = useT();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarId | null>(null);
  const chosen = avatar ?? AVATARS[taken % AVATARS.length]!;
  return (
    <Dialog open={open} onClose={onClose} title={t('room.addSeat')} closeLabel={t('ui.close')}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void onAdd(name, chosen).then(() => {
            setName('');
            setAvatar(null);
          });
        }}
      >
        <p className="text-muted">{t('room.addSeatHint')}</p>
        <TextField label={t('profile.name')} maxLength={24} value={name} onChange={(e) => setName(e.target.value)} />
        <AvatarPicker value={chosen} onChange={setAvatar} />
        <Button type="submit" disabled={name.trim().length < 2}>
          <Plus className="size-5" aria-hidden />
          {t('ui.add')}
        </Button>
      </form>
    </Dialog>
  );
}

export function PartyBar({ room, isHost, commands }: Pick<RoomProps, 'room' | 'isHost' | 'commands'>) {
  const { t, n } = useT();
  const catalog = useCatalog();
  const party = room.party!;
  const totals = Object.entries(party.totals).sort((a, b) => b[1] - a[1]);
  const name = (id: string) => room.seats.find((s) => s.id === id)?.name ?? t('results.left');
  return (
    <Card className="grid gap-3 border-plum-deep bg-plum text-night">
      <h2 className="text-2xl">
        {party.finished
          ? t('party.finished')
          : t('party.progress', { index: n(party.index + 1), total: n(party.games.length) })}
      </h2>
      <ol className="flex flex-wrap gap-2">
        {party.games.map((g, i) => (
          <li
            key={`${g.gameId}${i}`}
            aria-current={!party.finished && i === party.index ? 'step' : undefined}
            className={cx(
              'rounded-lg px-2.5 py-1 text-sm font-semibold',
              !party.finished && i === party.index ? 'bg-night text-white' : 'bg-white/50',
            )}
          >
            {i < party.index || party.finished ? '✓ ' : ''}
            {catalog.game(g.gameId)?.name}
          </li>
        ))}
      </ol>
      {totals.length > 0 && (
        <ol className="grid gap-1">
          {totals.slice(0, party.finished ? 20 : 5).map(([id, points], i) => (
            <li key={id} className="flex gap-3 font-medium">
              <span className="w-6">{n(i + 1)}</span>
              {name(id)}
              <span className="ms-auto font-display text-lg">{n(points)}</span>
            </li>
          ))}
        </ol>
      )}
      {isHost && (
        <div className="flex flex-wrap gap-2 text-ink">
          {!party.finished && (
            <Button size="sm" variant="secondary" onClick={() => void commands.run({ type: 'party-next' })}>
              {t('party.skip')}
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => void commands.run({ type: 'party-end' })}>
            {t('party.end')}
          </Button>
        </div>
      )}
    </Card>
  );
}
