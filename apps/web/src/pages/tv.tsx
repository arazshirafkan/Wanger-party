import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useStore } from 'zustand';
import { Trophy } from 'lucide-react';
import { roomCodeSchema, type GameSnapshot, type RoomSnapshot } from '@wanger/shared';
import { SCREEN } from '@wanger/game-engine/screen';
import { Avatar, Button, Confetti, cx, Spinner, TextField, Timer, useCountdown } from '@wanger/ui';
import { useRotation, useTitle } from '../components/common.tsx';
import { GameCover } from '../components/covers.tsx';
import { QrCode } from '../components/qr.tsx';
import { LanguageButton, Logo, ThemeButton } from '../components/shell.tsx';
import { GAME_UI, OPEN_ENDED } from '../games/index.ts';
import { ScreenContext, type GameProps } from '../games/kit.tsx';
import { api, ApiError } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { useCatalog } from '../lib/queries.ts';
import { inviteUrl, RoomConnection, roomUrl } from '../lib/room.ts';
import { ReactionLayer } from '../room/reactions.tsx';
import { resultTitle } from '../room/results.tsx';
import { TEAM_TILE } from '../room/commands.ts';

/** A view for a television or projector. It shows what everyone may see and cannot play. */
export function Tv() {
  const { code } = useParams();
  const parsed = roomCodeSchema.safeParse(code ?? '');
  // Everything is sized in rem, so one larger root makes it readable from the sofa.
  useEffect(() => {
    document.documentElement.dataset.screen = 'tv';
    return () => void delete document.documentElement.dataset.screen;
  }, []);
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="grid flex-1">
        <Suspense fallback={null}>
          {parsed.success ? <Watch key={parsed.data} code={parsed.data} /> : <EnterCode />}
        </Suspense>
      </main>
    </div>
  );
}

function EnterCode({ error }: { error?: string }) {
  const { t } = useT();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);
  useTitle(t('tv.title'));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = roomCodeSchema.safeParse(code.replace(/[\s-]/g, ''));
    setBad(!parsed.success);
    if (parsed.success) void navigate(`/tv/${parsed.data}`);
  };
  return (
    <div className="grid place-content-center justify-items-center gap-6 p-6 text-center">
      <Logo />
      <h1 className="text-5xl">{t('tv.title')}</h1>
      <p className="max-w-md text-lg text-muted">{error ?? t('tv.intro')}</p>
      <form onSubmit={submit} noValidate className="flex items-start gap-2">
        <TextField
          label={t('room.code')}
          hideLabel
          autoFocus
          dir="ltr"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={8}
          placeholder={t('room.codePlaceholder')}
          value={code}
          error={bad ? t('room.codeInvalid') : null}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="font-display text-2xl tracking-widest"
        />
        <Button type="submit">{t('tv.show')}</Button>
      </form>
      <div className="flex">
        <LanguageButton />
        <ThemeButton />
      </div>
    </div>
  );
}

function Watch({ code }: { code: string }) {
  const { t, error } = useT();
  const [conn, setConn] = useState<RoomConnection | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => {
    let live: RoomConnection | null = null;
    let gone = false;
    // A refused socket gives no reason, so ask first.
    void api<{ locked: boolean }>('GET', `/api/rooms/${code}`).then(
      (card) => {
        if (gone) return;
        if (card.locked) return setRefused('ROOM_LOCKED');
        live = new RoomConnection(roomUrl(code, true));
        setConn(live);
      },
      (e: unknown) => !gone && setRefused(e instanceof ApiError ? e.code : 'INTERNAL'),
    );
    return () => {
      gone = true;
      live?.close();
    };
  }, [code]);
  if (refused) return <EnterCode error={error(new ApiError(refused as ApiError['code'], 0))} />;
  return conn ? <Live code={code} conn={conn} /> : <Spinner label={t('room.connecting')} />;
}

function Live({ code, conn }: { code: string; conn: RoomConnection }) {
  const { t } = useT();
  const { room, game, offset, status } = useStore(conn.store);
  useTitle(t('room.title', { code }));
  if (status === 'closed') return <EnterCode error={t('tv.closed')} />;
  if (!room) return <Spinner label={t('room.connecting')} />;
  const over = game && ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(game.status);
  return (
    <>
      {!game ? (
        <Waiting room={room} />
      ) : over ? (
        <Finished room={room} game={game} />
      ) : (
        <Playing room={room} game={game} offset={offset} />
      )}
      <ReactionLayer conn={conn} name={(id) => room.seats.find((s) => s.id === id)?.name ?? ''} />
    </>
  );
}

const Join = ({ room, small }: { room: RoomSnapshot; small?: boolean }) => {
  const { t } = useT();
  return (
    <div className="grid justify-items-center gap-2 rounded-tile border-b-6 border-pool-deep bg-pool p-4 text-center text-night">
      {!room.locked && (
        <QrCode
          value={inviteUrl(room.code, room.locale)}
          label={t('room.qrLabel')}
          className={cx('rounded-xl', small ? 'w-28' : 'w-64')}
        />
      )}
      <p
        dir="ltr"
        className={cx('font-display leading-none tracking-[0.12em]', small ? 'text-3xl' : 'text-6xl')}
        data-testid="room-code"
      >
        {room.code}
      </p>
      {!small && (
        <p className="text-lg font-semibold">
          {t(room.locked ? 'room.locked' : 'tv.scan')} {!room.locked && <bdi dir="ltr">{location.host}</bdi>}
        </p>
      )}
    </div>
  );
};

function Waiting({ room }: { room: RoomSnapshot }) {
  const { t, n } = useT();
  const game = useCatalog().game(room.gameId);
  const tip = useRotation(game?.rules.length ?? 0);
  return (
    <div className="grid content-center items-center gap-8 p-8 lg:grid-cols-[auto_1fr]">
      <Join room={room} />
      <div className="grid gap-6">
        {game ? (
          <section className="grid items-center gap-5 rounded-tile bg-surface p-4 sm:grid-cols-[16rem_1fr]">
            <GameCover id={game.id} className="aspect-[16/10] w-full rounded-xl" />
            <div>
              <h1 className="text-5xl">{game.name}</h1>
              <p key={tip} className="mt-2 min-h-16 animate-rise text-xl">
                {game.rules[tip]}
              </p>
            </div>
          </section>
        ) : (
          <h1 className="text-5xl">{room.name || t('room.pickGame')}</h1>
        )}
        <section>
          <h2 className="mb-3 text-3xl">
            {t('room.people')}{' '}
            <span className="text-muted">
              {t('room.seats', { used: n(room.seats.length), capacity: n(room.capacity) })}
            </span>
          </h2>
          <ul className="flex flex-wrap gap-4">
            {room.seats.map((s) => (
              <li key={s.id} className="grid w-24 animate-pop justify-items-center gap-1 text-center">
                <Avatar id={s.avatar} size={72} className={s.connected ? undefined : 'opacity-40'} />
                <span className="w-full truncate font-semibold">{s.name}</span>
                <span className={cx('text-sm', s.ready ? 'text-success' : 'text-muted')}>
                  {s.ready ? `✓ ${t('room.isReady')}` : t('room.notReady')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Playing({ room, game, offset }: { room: RoomSnapshot; game: GameSnapshot; offset: number }) {
  const { t, n, clock } = useT();
  const meta = useCatalog().game(game.gameId);
  const paused = game.status === 'PAUSED';
  const left = useCountdown(paused ? null : game.deadline, offset);
  const Ui = GAME_UI[game.gameId];
  const person = (id: string) => room.seats.find((s) => s.id === id);
  const view = game.views[SCREEN];
  const props: GameProps<never> = {
    v: view as never,
    game,
    me: SCREEN,
    isHost: false,
    config: room.config,
    locale: room.locale,
    act: () => Promise.resolve(false),
    stream: () => Promise.resolve(),
    busy: false,
    myTurn: false,
    name: (id) => person(id)?.name ?? t('results.left'),
    avatar: (id) => person(id)?.avatar ?? 'ghost',
    teamOf: (id) => game.players.find((p) => p.id === id)?.team ?? null,
    secondsLeft: left,
    shared: false,
    screen: true,
  };
  const scores = Object.entries(game.scores).sort((a, b) => b[1] - a[1]);
  return (
    <div className="grid content-start gap-6 p-6 lg:grid-cols-[1fr_18rem]">
      <section>
        <header className="mb-5 flex items-center gap-4">
          <h1 className="text-4xl">{meta?.name}</h1>
          {game.totalRounds > 1 && !OPEN_ENDED.has(game.gameId) && (
            <p className="text-xl text-muted">
              {t('play.round', { round: n(game.round), total: n(game.totalRounds) })}
            </p>
          )}
          {left !== null && game.phase !== 'starting' && (
            <span className="ms-auto">
              <Timer seconds={left} display={clock(left)} label={t('play.timeLeft')} announce="" />
            </span>
          )}
        </header>
        {paused || view === undefined ? (
          <div className="grid justify-items-center gap-4 overflow-hidden rounded-tile bg-surface pb-8 text-center">
            <GameCover id={game.gameId} className="h-64 w-full" />
            <p className="font-display text-5xl">{t(paused ? 'play.paused' : 'play.getReady')}</p>
          </div>
        ) : (
          <ScreenContext value={true}>{Ui && <Ui key={game.sessionId} {...props} />}</ScreenContext>
        )}
      </section>
      <aside className="grid content-start gap-4">
        <ol className="grid gap-2" aria-label={t('play.scores')}>
          {game.teamScores
            ? Object.entries(game.teamScores)
                .sort((a, b) => b[1] - a[1])
                .map(([id, score]) => (
                  <li
                    key={id}
                    className={cx('flex rounded-2xl border-b-4 px-4 py-2 text-night', TEAM_TILE[Number(id)])}
                  >
                    <span className="font-semibold">{t('room.team', { team: n(Number(id) + 1) })}</span>
                    <span className="ms-auto font-display text-2xl">{n(score)}</span>
                  </li>
                ))
            : scores.map(([id, score]) => (
                <li key={id} className="flex items-center gap-2 rounded-2xl bg-surface p-2">
                  <Avatar id={props.avatar(id)} size={36} />
                  <span className="min-w-0 truncate font-semibold">{props.name(id)}</span>
                  <span className="ms-auto font-display text-2xl">{n(score)}</span>
                </li>
              ))}
        </ol>
        <Join room={room} small />
      </aside>
    </div>
  );
}

function Finished({ room, game }: { room: RoomSnapshot; game: GameSnapshot }) {
  const { t, n, list } = useT();
  const catalog = useCatalog();
  const r = game.result;
  const seat = (id: string) => room.seats.find((s) => s.id === id);
  const label = (s: { id: string; kind: string }) =>
    s.kind === 'team' ? t('room.team', { team: n(Number(s.id) + 1) }) : (seat(s.id)?.name ?? t('results.left'));
  return (
    <div className="grid content-center items-center gap-8 p-8 lg:grid-cols-2">
      {r && <Confetti />}
      <section className="grid justify-items-center gap-3 rounded-tile border-b-8 border-marigold-deep bg-marigold p-10 text-center text-night">
        <p className="text-xl font-semibold">{catalog.game(game.gameId)?.name}</p>
        {r && <Trophy className="size-20 animate-pop" aria-hidden />}
        <h1 className="text-6xl" data-testid="result-title">
          {resultTitle(room, game, { t, n, list })}
        </h1>
      </section>
      <ol className="grid gap-2">
        {r?.standings.slice(0, 10).map((s) => (
          <li key={`${s.kind}${s.id}`} className="flex items-center gap-4 rounded-2xl bg-surface px-4 py-2 text-xl">
            <span className="w-8 font-display text-3xl">{n(s.rank)}</span>
            {s.kind === 'player' && <Avatar id={seat(s.id)?.avatar ?? 'ghost'} size={44} />}
            <span className="truncate font-semibold">{label(s)}</span>
            <span className="ms-auto font-display text-3xl">{n(s.score)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
