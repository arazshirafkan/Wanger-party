import { useState } from 'react';
import { RotateCcw, RotateCw } from 'lucide-react';
import { rankOf, suitOf } from '@wanger/game-engine/cards';
import { Avatar, Button, cx, Dialog } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, Gained, NextButton, Note, Panel, type GameProps } from './kit.tsx';

interface View {
  hand: number[];
  playable: number[];
  drawn: number | null;
  counts: Record<string, number>;
  seats: string[];
  current: string;
  direction: 1 | -1;
  top: number;
  suit: number;
  penalty: number;
  deck: number;
  last: { kind: string; player: string; card?: number; count?: number; target?: string } | null;
  gifts: boolean;
  roundWinner: string | null;
  hands: Record<string, number[]> | null;
  gained: Record<string, number>;
}
const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
/** Drawn here rather than typed: many phones turn ♥ into a picture. Box 24 × 24. */
const SHAPES = {
  clubs: 'M12 2a4.6 4.6 0 0 0-4 6.9A4.6 4.6 0 1 0 11 16l-1.8 6h5.6L13 16a4.6 4.6 0 1 0 3-7.1A4.6 4.6 0 0 0 12 2z',
  diamonds: 'M12 1.5 20 12l-8 10.5L4 12z',
  hearts: 'M12 21.5C5 15.8 2 12.4 2 8.3A5.3 5.3 0 0 1 12 5.9a5.3 5.3 0 0 1 10 2.4c0 4.1-3 7.5-10 13.2z',
  spades:
    'M12 1.5C6 6.8 2.5 10 2.5 13.5a4.6 4.6 0 0 0 8.3 2.7L9.2 22.5h5.6l-1.6-6.3a4.6 4.6 0 0 0 8.3-2.7C21.5 10 18 6.8 12 1.5z',
};
function Suit({ suit, className }: { suit: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cx(suit === 1 || suit === 2 ? 'text-[#c8321c]' : 'text-night', className)}
    >
      <path d={SHAPES[SUITS[suit]!]} fill="currentColor" />
    </svg>
  );
}
const LETTERS: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

function useCardName() {
  const { t, n } = useT();
  return (card: number) => {
    const rank = rankOf(card);
    return t('cards.name', {
      rank: LETTERS[rank] ? t(`cards.rank.${LETTERS[rank]}`) : n(rank),
      suit: t(`cards.suit.${SUITS[suitOf(card)]}`),
    });
  };
}
function Face({ card, small }: { card: number; small?: boolean }) {
  const rank = rankOf(card);
  const suit = suitOf(card);
  return (
    <span
      dir="ltr"
      className={cx(
        'relative grid place-items-center rounded-xl border-2 border-b-4 border-[#b9c8c4] bg-white',
        small ? 'h-16 w-11' : 'h-24 w-16 sm:h-28 sm:w-20',
      )}
    >
      <span
        className={cx(
          'absolute start-1.5 top-0.5 font-display leading-none',
          small ? 'text-lg' : 'text-2xl',
          suit === 1 || suit === 2 ? 'text-[#c8321c]' : 'text-night',
        )}
      >
        {LETTERS[rank] ?? rank}
      </span>
      <Suit suit={suit} className={small ? 'mt-3 size-5' : 'mt-4 size-9'} />
    </span>
  );
}

export default function HaftKhabis(p: GameProps<View>) {
  const { t, n } = useT();
  const cardName = useCardName();
  const { v, game } = p;
  const [asking, setAsking] = useState<{ step: number; card: number } | null>(null);
  const [gift, setGift] = useState<number | null>(null);
  const card = asking?.step === game.step ? asking.card : null;
  const rest = v.hand.filter((x) => x !== card);
  const turn = game.phase === 'turn';
  const mine = turn && p.myTurn && !p.screen;
  const choose = (x: number) => {
    setGift(null);
    const rank = rankOf(x);
    // A jack needs a suit, a two needs a present and somebody to give it to.
    if (rank === 11 || (rank === 2 && v.gifts && v.hand.length > 1)) setAsking({ step: game.step, card: x });
    else void p.act({ type: 'play', card: x });
  };
  const play = (more: object) => {
    setAsking(null);
    void p.act({ type: 'play', card, ...more });
  };
  const lastLine =
    v.last &&
    t(`khabis.last.${v.last.target ? 'gift' : v.last.kind}`, {
      name: p.name(v.last.player),
      card: v.last.card === undefined ? '' : cardName(v.last.card),
      target: v.last.target ? p.name(v.last.target) : '',
      count: v.last.count ?? 0,
    });
  const Direction = v.direction === 1 ? RotateCw : RotateCcw;
  return (
    <Board>
      <ul className="flex flex-wrap justify-center gap-2" aria-label={t('khabis.players')}>
        {v.seats.map((id) => (
          <li
            key={id}
            className={cx(
              'flex items-center gap-2 rounded-xl border-b-4 py-1 ps-1 pe-3',
              turn && id === v.current ? 'border-marigold-deep bg-marigold text-night' : 'border-edge bg-surface',
            )}
          >
            <Avatar id={p.avatar(id)} size={34} />
            <span className="max-w-28 truncate font-semibold">{p.name(id)}</span>
            <span
              className={cx('rounded-lg px-2 font-display text-lg', v.counts[id] === 1 && 'bg-persimmon text-night')}
              aria-label={t('khabis.cards', { count: v.counts[id] ?? 0 })}
            >
              {n(v.counts[id] ?? 0)}
            </span>
          </li>
        ))}
      </ul>
      <section className="grid justify-items-center gap-3 rounded-tile border-b-6 border-persimmon-deep bg-persimmon px-4 py-6 text-center text-night">
        <div className="flex items-center gap-5">
          <span
            className="grid h-24 w-16 place-items-center rounded-xl border-b-4 border-night bg-pool-deep text-center text-white sm:h-28 sm:w-20"
            aria-label={t('khabis.deck', { count: v.deck })}
            role="img"
          >
            <span className="font-display text-2xl">{n(v.deck)}</span>
          </span>
          <span data-testid="top" role="img" aria-label={t('khabis.top', { card: cardName(v.top) })}>
            <span key={v.top} className="block animate-pop">
              <Face card={v.top} />
            </span>
          </span>
          <span className="grid justify-items-center gap-1">
            <Direction className="size-8" aria-label={t(v.direction === 1 ? 'khabis.clockwise' : 'khabis.counter')} />
            {suitOf(v.top) !== v.suit && (
              <span className="grid justify-items-center rounded-xl bg-white p-2">
                <Suit suit={v.suit} className="size-7" />
                <span className="text-sm">{t(`cards.suit.${SUITS[v.suit]}`)}</span>
              </span>
            )}
          </span>
        </div>
        {lastLine && <p className="font-semibold">{lastLine}</p>}
        {v.penalty > 0 && <p className="font-display text-2xl">{t('khabis.penalty', { count: v.penalty })}</p>}
      </section>

      {game.phase === 'round-end' && (
        <>
          <h2 className="text-center text-3xl">
            {v.roundWinner ? t('khabis.won', { name: p.name(v.roundWinner) }) : t('khabis.draw')}
          </h2>
          <Gained p={p} gained={v.gained} />
          <NextButton p={p} />
        </>
      )}
      {turn && (
        <p className="text-center text-xl font-semibold" role="status">
          {v.current === p.me ? t('play.yourTurn') : t('play.turnOf', { name: p.name(v.current) })}
        </p>
      )}
      {!p.screen && turn && (
        <Panel title={t('khabis.hand')}>
          <ul className="flex flex-wrap justify-center gap-2" aria-label={t('khabis.hand')}>
            {v.hand.map((x) => {
              const ok = mine && v.playable.includes(x);
              return (
                <li key={x}>
                  <button
                    type="button"
                    data-card={x}
                    disabled={!ok || p.busy}
                    aria-label={cardName(x)}
                    onClick={() => choose(x)}
                    className={cx(
                      'rounded-xl transition',
                      ok ? 'outline-3 outline-marigold-deep hover:-translate-y-1.5' : mine && 'opacity-45',
                      x === v.drawn && 'animate-pop',
                    )}
                  >
                    <Face card={x} />
                  </button>
                </li>
              );
            })}
          </ul>
          {mine && (
            <div className="flex justify-center">
              {v.drawn === null ? (
                <Button
                  variant={v.playable.length ? 'secondary' : 'primary'}
                  loading={p.busy}
                  onClick={() => void p.act({ type: 'draw' })}
                >
                  {v.penalty > 0 ? t('khabis.takePenalty', { count: v.penalty }) : t('khabis.take')}
                </Button>
              ) : (
                <Button variant="secondary" loading={p.busy} onClick={() => void p.act({ type: 'pass' })}>
                  {t('khabis.keep')}
                </Button>
              )}
            </div>
          )}
        </Panel>
      )}
      {!turn && v.hands && (
        <Panel title={t('khabis.left')}>
          <ul className="grid gap-3">
            {v.seats.map((id) => (
              <li key={id} className="flex flex-wrap items-center gap-2">
                <span className="w-24 truncate font-semibold">{p.name(id)}</span>
                {(v.hands![id] ?? []).map((x) => (
                  <span key={x} role="img" aria-label={cardName(x)}>
                    <Face card={x} small />
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {!p.screen && turn && v.hand.length === 0 && <Note>{t('play.watching')}</Note>}

      <Dialog
        open={card !== null && mine}
        onClose={() => setAsking(null)}
        title={t(card !== null && rankOf(card) === 11 ? 'khabis.pickSuit' : 'khabis.pickGift')}
        closeLabel={t('ui.close')}
      >
        {card !== null && rankOf(card) === 11 ? (
          <div className="grid grid-cols-2 gap-3">
            {SUITS.map((s, i) => (
              <button
                key={s}
                type="button"
                onClick={() => play({ suit: i })}
                className="grid justify-items-center gap-1 rounded-2xl border-b-4 border-line bg-white p-4 font-semibold text-night hover:-translate-y-0.5"
              >
                <Suit suit={i} className="size-10" />
                {t(`cards.suit.${s}`)}
              </button>
            ))}
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap justify-center gap-2" role="group" aria-label={t('khabis.giftCard')}>
              {rest.map((x) => (
                <button
                  key={x}
                  type="button"
                  aria-label={cardName(x)}
                  aria-pressed={gift === x}
                  onClick={() => setGift(x)}
                  className={cx('rounded-xl', gift === x && 'outline-4 outline-offset-2 outline-marigold-deep')}
                >
                  <Face card={x} small />
                </button>
              ))}
            </div>
            <p>{t('khabis.giftTo')}</p>
            <div className="flex flex-wrap gap-2">
              {v.seats
                .filter((id) => id !== p.me)
                .map((id) => (
                  <Button
                    key={id}
                    variant="secondary"
                    disabled={gift === null}
                    onClick={() => play({ target: id, gift })}
                  >
                    <Avatar id={p.avatar(id)} size={28} />
                    {p.name(id)}
                  </Button>
                ))}
            </div>
          </div>
        )}
      </Dialog>
    </Board>
  );
}
