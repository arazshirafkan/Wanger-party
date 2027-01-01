import {
  Anchor,
  Apple,
  Bell,
  Bike,
  Bird,
  Camera,
  Cat,
  Cherry,
  Cloud,
  Fish,
  Flower,
  Ghost,
  Gift,
  Heart,
  Key,
  Leaf,
  Moon,
  Plane,
  Rocket,
  Sailboat,
  Snowflake,
  Star,
  Sun,
  Umbrella,
} from 'lucide-react';
import { Avatar, cx, Progress } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, NextButton, Note, type GameProps } from './kit.tsx';

interface View {
  mode: 'turns' | 'race';
  current: string | null;
  cards: { face: number | null; matched: boolean; owner: string | null }[];
  moves: number;
  done: boolean;
  progress: Record<string, { pairs: number; moves: number }> | null;
  pairs: number;
}
/** Names double as translation keys, so the cards work without seeing them. */
export const FACES = [
  ['anchor', Anchor],
  ['apple', Apple],
  ['bell', Bell],
  ['bike', Bike],
  ['bird', Bird],
  ['camera', Camera],
  ['cat', Cat],
  ['cherry', Cherry],
  ['cloud', Cloud],
  ['fish', Fish],
  ['flower', Flower],
  ['ghost', Ghost],
  ['gift', Gift],
  ['heart', Heart],
  ['key', Key],
  ['leaf', Leaf],
  ['moon', Moon],
  ['plane', Plane],
  ['rocket', Rocket],
  ['sailboat', Sailboat],
  ['snowflake', Snowflake],
  ['star', Star],
  ['sun', Sun],
  ['umbrella', Umbrella],
] as const;
const TONES = ['bg-persimmon', 'bg-marigold', 'bg-pool', 'bg-plum', 'bg-sky', 'bg-rose', 'bg-lime'];

export default function MemoryCards(p: GameProps<View>) {
  const { t, n } = useT();
  const { v, game } = p;
  const playable = game.phase === 'playing' && p.myTurn;
  return (
    <Board>
      <div className="flex min-h-12 items-center justify-center gap-3 text-xl font-semibold" role="status">
        {v.current && game.phase !== 'round-end' && (
          <>
            <Avatar id={p.avatar(v.current)} size={40} />
            {v.current === p.me ? t('play.yourTurn') : t('play.turnOf', { name: p.name(v.current) })}
          </>
        )}
        {v.mode === 'race' && (v.done ? t('memory.finished', { count: v.moves }) : t('memory.race'))}
      </div>
      {/* In a race everyone has their own board, so a shared screen shows only the progress. */}
      {!(p.screen && v.mode === 'race') && (
        <div
          className={cx(
            'mx-auto grid w-full gap-2 sm:gap-3',
            v.cards.length <= 16
              ? 'max-w-lg grid-cols-4'
              : v.cards.length <= 24
                ? 'max-w-3xl grid-cols-4 sm:grid-cols-6'
                : 'max-w-4xl grid-cols-6 sm:grid-cols-9',
          )}
        >
          {v.cards.map((c, i) => {
            const face = c.face === null ? null : FACES[c.face % FACES.length]!;
            const Icon = face?.[1];
            return (
              <button
                key={i}
                type="button"
                data-card={i}
                disabled={!playable || c.face !== null || p.busy}
                onClick={() => void p.act({ type: 'flip', card: i })}
                aria-label={t(face ? 'memory.open' : 'memory.closed', {
                  index: n(i + 1),
                  face: face ? t(`face.${face[0]}`) : '',
                })}
                className={cx(
                  'grid aspect-square place-items-center rounded-xl border-b-4 transition',
                  face
                    ? `${TONES[c.face! % TONES.length]} animate-pop border-night/40 text-night`
                    : 'border-night bg-pool-deep text-white enabled:hover:-translate-y-1',
                  c.matched && 'opacity-45',
                )}
              >
                {Icon ? (
                  <Icon className="size-3/5" aria-hidden />
                ) : (
                  <span className="font-display text-2xl opacity-60" aria-hidden>
                    W
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {v.progress && (
        <ul className="grid gap-2">
          {Object.entries(v.progress).map(([id, x]) => (
            <li key={id} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-3">
              <span className="truncate">{p.name(id)}</span>
              <Progress value={x.pairs} max={v.pairs} label={p.name(id)} />
              <span>{n(x.pairs)}</span>
            </li>
          ))}
        </ul>
      )}
      {game.phase === 'round-end' ? (
        <NextButton p={p} />
      ) : (
        !playable && v.mode === 'turns' && <Note>{t('memory.watch')}</Note>
      )}
    </Board>
  );
}
