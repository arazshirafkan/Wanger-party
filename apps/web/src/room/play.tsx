import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronsRight, Hand, ListOrdered, MoreVertical, Pause, Play as PlayIcon, Square } from 'lucide-react';
import type { GameSnapshot } from '@wanger/shared';
import {
  Avatar,
  Button,
  cx,
  Dialog,
  Drawer,
  IconButton,
  Menu,
  menuItemClass,
  Spinner,
  Timer,
  useCountdown,
  useToast,
} from '@wanger/ui';
import { GameCover } from '../components/covers.tsx';
import { useT } from '../lib/i18n.ts';
import { useCatalog } from '../lib/queries.ts';
import { cue } from '../lib/sound.ts';
import { COVER_EACH_PHASE, GAME_UI, OPEN_ENDED, OPEN_GAMES, OPEN_PHASES } from '../games/index.ts';
import type { Action, GameProps } from '../games/kit.tsx';
import { TEAM_TILE, type RoomProps } from './commands.ts';
import { ReportButton } from './report.tsx';

/**
 * Which of this device's seats should hold it next. Stays put while the current
 * seat still has something to do, or when nobody here does.
 */
export function nextSeat(current: string, mine: readonly string[], pending: readonly string[]): string {
  if (pending.includes(current)) return current;
  const from = mine.indexOf(current);
  const order = [...mine.slice(from + 1), ...mine.slice(0, from + 1)];
  return order.find((s) => pending.includes(s)) ?? current;
}

const LAST_SECONDS = 5;
/** Right or wrong, told from the scores, so every game with points gets it without extra work. */
export function feedback(before: GameSnapshot, now: GameSnapshot, mine: readonly string[]): 'right' | 'wrong' | null {
  if (before.sessionId !== now.sessionId || before.step === now.step) return null;
  const gain = (id: string) => (now.scores[id] ?? 0) - (before.scores[id] ?? 0);
  if (mine.some((id) => gain(id) > 0)) return 'right';
  const roundOver = now.status === 'ROUND_COMPLETED' && before.status !== 'ROUND_COMPLETED';
  return roundOver && Object.keys(now.scores).some((id) => gain(id) > 0) ? 'wrong' : null;
}

export function Play({
  room,
  game,
  isHost,
  commands,
  offset,
  act,
}: RoomProps & { game: GameSnapshot; act: (as: string, a: Action) => Promise<void> }) {
  const { t, n, clock, error } = useT();
  const toast = useToast();
  const catalog = useCatalog();
  const { run } = commands;
  const mine = useMemo(() => room.mySeats.filter((s) => s in game.views), [room.mySeats, game.views]);
  const [chosen, setSeat] = useState(mine[0] ?? '');
  const seat = mine.includes(chosen) ? chosen : (mine[0] ?? '');
  const [confirmed, setConfirmed] = useState('');
  const [panel, setPanel] = useState<'scores' | 'end' | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const shared = mine.length > 1;
  const holder = COVER_EACH_PHASE.has(game.gameId) ? `${seat}/${game.round}/${game.phase}` : seat;
  // Some games and phases show nothing private, so passing the device would only slow people down.
  const together = Boolean(OPEN_PHASES[game.gameId]?.includes(game.phase));
  const open = together || OPEN_GAMES.has(game.gameId);
  // After a phase everyone watched, nobody in particular is holding the device.
  if (shared && together && confirmed) setConfirmed('');
  const wanted = shared && !together ? nextSeat(seat, mine, game.pending) : seat;
  if (wanted !== seat) setSeat(wanted);
  const curtain = shared && !open && confirmed !== holder;
  const myTurn = game.status === 'IN_PROGRESS' && game.pending.includes(seat);
  useEffect(() => {
    if (myTurn) cue('turn');
  }, [myTurn, game.round]);

  const before = useRef(game);
  useEffect(() => {
    const kind = feedback(before.current, game, mine);
    before.current = game;
    if (kind) cue(kind);
  }, [game, mine]);
  const paused = game.status === 'PAUSED';
  const starting = game.status === 'STARTING';
  const left = useCountdown(paused ? null : game.deadline, offset);
  // Only for whoever still has something to do; the rest can relax.
  const hurry = myTurn && left !== null && left > 0 && left <= LAST_SECONDS ? left : null;
  useEffect(() => {
    if (hurry) cue('tick');
  }, [hurry]);
  const meta = catalog.game(game.gameId);
  const Ui = GAME_UI[game.gameId];
  const person = (id: string) => room.seats.find((s) => s.id === id);
  const name = (id: string) => person(id)?.name ?? t('results.left');
  const send = async (action: Action): Promise<boolean> => {
    inFlight.current = true;
    setBusy(true);
    try {
      await act(seat, action);
      return true;
    } catch (e) {
      toast(error(e), 'bad');
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const view = game.views[seat];
  const props: GameProps<never> | null =
    view === undefined
      ? null
      : {
          v: view as never,
          game,
          me: seat,
          isHost,
          config: room.config,
          locale: room.locale,
          act: send,
          stream: (a) => act(seat, a),
          busy,
          myTurn,
          name,
          avatar: (id) => person(id)?.avatar ?? 'ghost',
          teamOf: (id) => game.players.find((p) => p.id === id)?.team ?? null,
          secondsLeft: left,
          shared,
        };
  return (
    <div className="mx-auto max-w-5xl px-3 pb-10 sm:px-6">
      <div className="sticky top-16 z-10 -mx-3 mb-5 flex items-center gap-2 border-b-2 border-line bg-bg px-3 py-2 sm:mx-0 sm:px-0">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl sm:text-2xl">{meta?.name}</h1>
          {game.totalRounds > 1 && !OPEN_ENDED.has(game.gameId) && (
            <p className="text-sm text-muted" data-testid="round">
              {t('play.round', { round: n(game.round), total: n(game.totalRounds) })}
            </p>
          )}
        </div>
        {left !== null && !starting && (
          <Timer seconds={left} display={clock(left)} label={t('play.timeLeft')} announce={t('play.tenSeconds')} />
        )}
        <IconButton label={t('play.scores')} onClick={() => setPanel('scores')}>
          <ListOrdered />
        </IconButton>
        {isHost && (
          <>
            <IconButton
              label={t(paused ? 'play.resume' : 'play.pause')}
              onClick={() => void run({ type: paused ? 'resume' : 'pause' })}
            >
              {paused ? <PlayIcon /> : <Pause />}
            </IconButton>
            <Menu label={t('play.hostMenu')} trigger={<MoreVertical className="size-5" aria-hidden />}>
              <button
                type="button"
                className={menuItemClass}
                disabled={paused}
                onClick={() => void run({ type: 'skip' })}
              >
                <ChevronsRight aria-hidden className="rtl:-scale-x-100" />
                {t('play.skip')}
              </button>
              <button type="button" className={menuItemClass} onClick={() => setPanel('end')}>
                <Square aria-hidden />
                {t('play.end')}
              </button>
            </Menu>
          </>
        )}
      </div>

      {shared && !starting && (
        <div role="group" aria-label={t('play.seats')} className="mb-4 flex flex-wrap gap-2">
          {mine.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === seat}
              onClick={() => setSeat(id)}
              className={cx(
                'inline-flex min-h-11 items-center gap-2 rounded-xl border-2 px-2.5 font-semibold',
                id === seat ? 'border-ink' : 'border-transparent bg-surface',
              )}
            >
              <Avatar id={person(id)?.avatar ?? 'ghost'} size={28} />
              {name(id)}
              {game.pending.includes(id) && (
                <span className="size-2.5 rounded-full bg-persimmon" aria-label={t('play.toPlay')} />
              )}
            </button>
          ))}
        </div>
      )}

      {starting ? (
        <section className="grid justify-items-center gap-4 overflow-hidden rounded-tile bg-surface pb-8 text-center">
          <GameCover id={game.gameId} className="h-56 w-full" />
          <p className="animate-pop font-display text-5xl">{t('play.getReady')}</p>
          <p className="max-w-md px-4 text-lg text-muted">{meta?.tagline}</p>
        </section>
      ) : paused ? (
        <section
          role="status"
          className="grid justify-items-center gap-4 rounded-tile border-b-6 border-sky-deep bg-sky p-10 text-center text-night"
        >
          <Pause className="size-14" aria-hidden />
          <h2 className="text-4xl">{t('play.paused')}</h2>
          {isHost ? (
            <Button size="lg" onClick={() => void run({ type: 'resume' })}>
              {t('play.resume')}
            </Button>
          ) : (
            <p>{t('play.pausedHint')}</p>
          )}
        </section>
      ) : !props ? (
        <section role="status" className="rounded-tile bg-surface p-8 text-center">
          <h2 className="text-3xl">{t('play.watching')}</h2>
          <p className="mt-2 text-muted">{t('play.watchingHint')}</p>
        </section>
      ) : curtain ? (
        <section
          data-testid="curtain"
          className="grid min-h-96 place-items-center rounded-tile border-b-6 border-plum-deep bg-plum p-8 text-center text-night"
        >
          <div className="grid justify-items-center gap-4">
            <Avatar id={person(seat)?.avatar ?? 'ghost'} size={110} />
            <h2 className="text-4xl">{t('play.passTo', { name: name(seat) })}</h2>
            <p>{t('play.passHint')}</p>
            <Button size="lg" onClick={() => setConfirmed(holder)}>
              <Hand className="size-6" aria-hidden />
              {t('play.iAm', { name: name(seat) })}
            </Button>
          </div>
        </section>
      ) : (
        <Suspense fallback={<Spinner label={t('ui.loading')} />}>
          {/* Keyed by seat, so one person's half-typed answer never appears for the next. */}
          <div key={seat}>{Ui && <Ui {...props} />}</div>
        </Suspense>
      )}

      <Drawer
        open={panel === 'scores'}
        onClose={() => setPanel(null)}
        title={t('play.scores')}
        closeLabel={t('ui.close')}
      >
        <Scoreboard room={room} game={game} />
        <div className="mt-6">
          <ReportButton room={room} />
        </div>
      </Drawer>
      <Dialog
        open={panel === 'end'}
        onClose={() => setPanel(null)}
        title={t('play.endConfirm')}
        closeLabel={t('ui.close')}
      >
        <p className="mb-4">{t('play.endHint')}</p>
        <Button
          variant="danger"
          onClick={() => {
            setPanel(null);
            void run({ type: 'end' });
          }}
        >
          {t('play.end')}
        </Button>
      </Dialog>
    </div>
  );
}

function Scoreboard({ room, game }: { room: RoomProps['room']; game: GameSnapshot }) {
  const { t, n } = useT();
  const teams = game.teamScores && Object.entries(game.teamScores).sort((a, b) => b[1] - a[1]);
  const hidden = !Object.keys(game.scores).length;
  const players = [...game.players].sort((a, b) => (game.scores[b.id] ?? 0) - (game.scores[a.id] ?? 0));
  return (
    <div className="grid gap-5">
      {teams && (
        <ol className="grid gap-2">
          {teams.map(([id, score]) => (
            <li
              key={id}
              className={cx('flex items-center rounded-2xl border-b-4 px-4 py-3 text-night', TEAM_TILE[Number(id)])}
            >
              <span className="font-semibold">{t('room.team', { team: n(Number(id) + 1) })}</span>
              <span className="ms-auto font-display text-2xl">{n(score)}</span>
            </li>
          ))}
        </ol>
      )}
      <ol className="grid gap-2">
        {players.map((p) => {
          const s = room.seats.find((x) => x.id === p.id);
          return (
            <li key={p.id} className="flex items-center gap-3">
              <Avatar id={s?.avatar ?? 'ghost'} size={36} className={p.active ? undefined : 'opacity-40'} />
              <span className="min-w-0 flex-1 truncate">
                {s?.name ?? t('results.left')}
                {!p.active && <span className="text-sm text-muted"> · {t('play.out')}</span>}
                {s && !s.connected && <span className="text-sm text-muted"> · {t('room.away')}</span>}
              </span>
              {!hidden && !teams && <span className="font-display text-xl">{n(game.scores[p.id] ?? 0)}</span>}
            </li>
          );
        })}
      </ol>
      {hidden && !teams && <p className="text-sm text-muted">{t('play.scoresHidden')}</p>}
    </div>
  );
}
