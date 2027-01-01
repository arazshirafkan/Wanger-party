import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useStore } from 'zustand';
import { roomCodeSchema } from '@wanger/shared';
import { Button, Card, Spinner } from '@wanger/ui';
import { ButtonLink, Page, useTitle } from '../components/common.tsx';
import { GuestFields, useGuest } from '../components/guest.tsx';
import { api, ApiError } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { queryClient, useCatalog, useGet, useMe, useSend, type RoomCard } from '../lib/queries.ts';
import { RoomConnection, roomUrl } from '../lib/room.ts';
import { Lobby } from '../room/lobby.tsx';
import { Play } from '../room/play.tsx';
import { ReactionLayer } from '../room/reactions.tsx';
import { Results } from '../room/results.tsx';
import { useRoomCommands } from '../room/commands.ts';
import { takePlan } from './party.tsx';

export function RoomPage() {
  const { t, error } = useT();
  const raw = useParams().code ?? '';
  const parsed = roomCodeSchema.safeParse(raw);
  const code = parsed.success ? parsed.data : null;
  const { me, loading } = useMe();
  const card = useGet<RoomCard & { member: boolean }>(`/api/rooms/${code}`, code !== null);
  if (!code || (card.error instanceof ApiError && card.error.code === 'ROOM_NOT_FOUND'))
    return (
      <Page title={t('room.missing')} intro={t('room.missingHint')}>
        <ButtonLink to="/">{t('notFound.home')}</ButtonLink>
      </Page>
    );
  if (card.error && !card.data)
    return (
      <Page title={t('ui.failed')} intro={error(card.error)}>
        <Button onClick={() => void card.refetch()}>{t('ui.retry')}</Button>
      </Page>
    );
  if (loading || !card.data) return <Spinner label={t('ui.loading')} />;
  if (me && card.data.member) return <Connected key={`${code}${me.id}`} code={code} />;
  return <JoinRoom card={card.data} />;
}

function JoinRoom({ card }: { card: RoomCard }) {
  const { t, n } = useT();
  const { me } = useMe();
  const catalog = useCatalog();
  const guest = useGuest();
  const join = useSend(() => api('POST', `/api/rooms/${card.code}/join`), {
    onSuccess: () => void queryClient.resetQueries({ queryKey: [`/api/rooms/${card.code}`] }),
  });
  // An accepted invitation or a tournament match already said yes; asking again is one tap too many.
  const asked = useRef((useLocation().state as { join?: boolean } | null)?.join === true);
  useEffect(() => {
    if (!asked.current || !me || card.locked) return;
    asked.current = false;
    join.mutate();
  });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (me || (await guest.enter())) join.mutate();
  };
  const game = catalog.game(card.gameId);
  return (
    <Page
      title={card.name || game?.name || t('room.unnamed')}
      intro={[
        game?.name ?? t('room.noGame'),
        t('room.seats', { used: n(card.players), capacity: n(card.capacity) }),
        ...(card.playing ? [t('room.inProgress')] : []),
      ].join(' · ')}
    >
      <Card className="max-w-md">
        {card.locked ? (
          <p>{t('error.ROOM_LOCKED')}</p>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="grid gap-4" noValidate>
            {!me && <GuestFields guest={guest} />}
            <Button type="submit" size="lg" loading={guest.busy || join.isPending}>
              {t('room.joinNow')}
            </Button>
          </form>
        )}
      </Card>
    </Page>
  );
}

function Connected({ code }: { code: string }) {
  const [conn, setConn] = useState<RoomConnection | null>(null);
  useEffect(() => {
    const c = new RoomConnection(roomUrl(code));
    setConn(c);
    return () => c.close();
  }, [code]);
  return conn ? <Live code={code} conn={conn} /> : null;
}
const online = (notify: () => void) => {
  addEventListener('online', notify);
  addEventListener('offline', notify);
  return () => {
    removeEventListener('online', notify);
    removeEventListener('offline', notify);
  };
};

function Live({ code, conn }: { code: string; conn: RoomConnection }) {
  const { t } = useT();
  const navigate = useNavigate();
  const catalog = useCatalog();
  const state = useStore(conn.store);
  const isOnline = useSyncExternalStore(online, () => navigator.onLine);
  const commands = useRoomCommands(conn);
  const { room, game, status } = state;
  const gameName = catalog.game(room?.gameId)?.name;
  useTitle(gameName ? `${gameName} (${code})` : t('room.title', { code }));

  // A refused socket gives no reason, so ask the API whether we still belong here.
  useEffect(() => {
    if (status !== 'reconnecting') return;
    const timer = setTimeout(() => void queryClient.invalidateQueries({ queryKey: [`/api/rooms/${code}`] }), 4000);
    return () => clearTimeout(timer);
  }, [status, code]);
  const { run } = commands;
  const isHost = Boolean(room?.seats.some((s) => s.isHost && room.mySeats.includes(s.id)));
  useEffect(() => {
    if (!isHost) return;
    const plan = takePlan();
    if (plan?.length) void run({ type: 'party-start', games: plan });
  }, [isHost, run]);

  if (status === 'closed')
    return (
      <Page
        title={t(`closed.${state.closedReason ?? 'left'}.title`)}
        intro={t(`closed.${state.closedReason ?? 'left'}.hint`)}
      >
        <Button
          onClick={() => {
            queryClient.removeQueries({ queryKey: [`/api/rooms/${code}`] });
            void navigate('/');
          }}
        >
          {t('notFound.home')}
        </Button>
      </Page>
    );
  if (!room) return <Spinner label={t('room.connecting')} />;
  const props = { room, isHost, commands, offset: state.offset };
  const over = game && ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(game.status);
  return (
    <>
      {status !== 'open' && (
        <p role="status" className="sticky top-16 z-20 bg-marigold px-4 py-2 text-center font-semibold text-night">
          {t(isOnline ? 'room.reconnecting' : 'room.offline')}
        </p>
      )}
      {!game ? (
        <Lobby {...props} />
      ) : over ? (
        <Results key={game.sessionId} {...props} game={game} />
      ) : (
        <Play key={game.sessionId} {...props} game={game} act={conn.act} />
      )}
      <ReactionLayer conn={conn} name={(id) => room.seats.find((s) => s.id === id)?.name ?? ''} />
    </>
  );
}
