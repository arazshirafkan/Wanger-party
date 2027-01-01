import { useEffect } from 'react';
import { Trophy } from 'lucide-react';
import type { GameSnapshot } from '@wanger/shared';
import { Avatar, Button, Confetti, cx } from '@wanger/ui';
import { ButtonLink } from '../components/common.tsx';
import { useT } from '../lib/i18n.ts';
import { queryClient, useCatalog, useMe } from '../lib/queries.ts';
import { cue } from '../lib/sound.ts';
import type { RoomProps } from './commands.ts';
import { PartyBar } from './lobby.tsx';
import { ReactionBar } from './reactions.tsx';
import { ReportButton } from './report.tsx';

type Texts = Pick<ReturnType<typeof useT>, 't' | 'n' | 'list'>;
function winnerNames(room: RoomProps['room'], game: GameSnapshot, { t, n }: Pick<Texts, 't' | 'n'>): string[] {
  const r = game.result;
  if (r?.standings[0]?.kind === 'team')
    return r.standings.filter((s) => s.rank === 1).map((s) => t('room.team', { team: n(Number(s.id) + 1) }));
  return r?.winners.map((id) => room.seats.find((s) => s.id === id)?.name ?? t('results.left')) ?? [];
}
/** The one sentence that says how it ended. Also used on a shared screen. */
export function resultTitle(room: RoomProps['room'], game: GameSnapshot, texts: Texts): string {
  const { t, list } = texts;
  const r = game.result;
  if (!r) return t('results.ended');
  if (r.outcome) return t(`outcome.${r.outcome}`);
  const names = winnerNames(room, game, texts);
  return names.length ? t('results.winner', { count: names.length, names: list(names) }) : t('results.noWinner');
}

export function Results({ room, game, isHost, commands }: RoomProps & { game: GameSnapshot }) {
  const { t, n, list } = useT();
  const { me } = useMe();
  const catalog = useCatalog();
  const { run, busy } = commands;
  const r = game.result;
  const won = Boolean(r?.winners.some((w) => room.mySeats.includes(w)));
  useEffect(() => {
    if (won) cue('win');
    void queryClient.invalidateQueries({ queryKey: ['/api/me/history?page=1'] });
  }, [won]);
  const seat = (id: string) => room.seats.find((s) => s.id === id);
  const label = (s: { id: string; kind: 'player' | 'team' }) =>
    s.kind === 'team' ? t('room.team', { team: n(Number(s.id) + 1) }) : (seat(s.id)?.name ?? t('results.left'));
  const winners = winnerNames(room, game, { t, n });
  const title = resultTitle(room, game, { t, n, list });
  const party = room.party;
  return (
    <div className="mx-auto grid max-w-3xl gap-6 px-4 py-8">
      {won && <Confetti />}
      <section
        className={cx(
          'grid justify-items-center gap-2 rounded-tile border-b-6 p-8 text-center text-night',
          r ? 'border-marigold-deep bg-marigold' : 'border-sky-deep bg-sky',
        )}
      >
        <p className="font-semibold">{catalog.game(game.gameId)?.name}</p>
        {r && <Trophy className="size-14 animate-pop" aria-hidden />}
        <h1 className="text-4xl sm:text-5xl" data-testid="result-title">
          {title}
        </h1>
        {r?.outcome && winners.length > 0 && !r.cooperative && (
          <p className="text-lg">{t('results.winner', { count: winners.length, names: list(winners) })}</p>
        )}
        {!r && <p>{t(game.status === 'EXPIRED' ? 'results.expired' : 'results.cancelled')}</p>}
      </section>
      {r && r.standings.length > 0 && (
        <ol className="grid gap-2" aria-label={t('results.title')}>
          {r.standings.map((s) => (
            <li
              key={`${s.kind}${s.id}`}
              className={cx(
                'flex items-center gap-4 rounded-2xl border-b-4 px-4 py-3',
                s.kind === 'player' && room.mySeats.includes(s.id)
                  ? 'border-pool-deep bg-pool text-night'
                  : 'border-edge bg-surface',
              )}
            >
              <span className="w-8 font-display text-2xl">{n(s.rank)}</span>
              {s.kind === 'player' && <Avatar id={seat(s.id)?.avatar ?? 'ghost'} size={40} />}
              <span className="min-w-0 truncate font-semibold">{label(s)}</span>
              <span className="ms-auto font-display text-2xl">{n(s.score)}</span>
            </li>
          ))}
        </ol>
      )}
      {party && <PartyBar room={room} isHost={isHost} commands={commands} />}
      <div className="flex flex-wrap justify-center gap-3">
        {isHost ? (
          <>
            {!party && !room.tournamentMatchId && (
              <Button size="lg" loading={busy === 'rematch'} onClick={() => void run({ type: 'rematch' })}>
                {t('results.rematch')}
              </Button>
            )}
            <Button
              size="lg"
              variant="secondary"
              loading={busy === 'lobby'}
              onClick={() => void run({ type: 'lobby' })}
            >
              {t(party ? 'party.toLobby' : 'results.another')}
            </Button>
          </>
        ) : (
          <p role="status" className="text-muted">
            {t('results.waitHost')}
          </p>
        )}
        {room.tournamentMatchId && (
          <ButtonLink to="/tournaments" size="lg" variant="secondary">
            {t('nav.tournaments')}
          </ButtonLink>
        )}
      </div>
      <div className="grid justify-items-center gap-2">
        <ReactionBar run={run} />
        <ReportButton room={room} />
      </div>
      {me?.isGuest && (
        <p className="text-center">
          <ButtonLink to="/sign-up" variant="quiet" size="sm">
            {t('auth.keepProgress')}
          </ButtonLink>
        </p>
      )}
    </div>
  );
}
