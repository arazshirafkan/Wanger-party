import { HandFist, Hand, Scissors } from 'lucide-react';
import { Avatar, cx } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, Gained, Note, Progressed, type GameProps } from './kit.tsx';

type H = 'rock' | 'paper' | 'scissors';
interface View {
  mine: H | null;
  chosen: string[];
  hands: Record<string, H> | null;
  gained: Record<string, number>;
}
const HANDS: [H, typeof Hand, string][] = [
  ['rock', HandFist, 'bg-sky border-sky-deep'],
  ['paper', Hand, 'bg-marigold border-marigold-deep'],
  ['scissors', Scissors, 'bg-persimmon border-persimmon-deep'],
];
export default function RockPaperScissors(p: GameProps<View>) {
  const { t } = useT();
  const { v } = p;
  if (v.hands)
    return (
      <Board>
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3">
          {Object.entries(v.hands).map(([id, h]) => {
            const [, Icon, tone] = HANDS.find(([x]) => x === h)!;
            return (
              <li
                key={id}
                className={cx(
                  'grid animate-pop justify-items-center gap-2 rounded-tile border-b-6 p-4 text-night',
                  tone,
                )}
              >
                <Icon className="size-16" aria-hidden />
                <span className="font-display text-xl">{t(`rps.${h}`)}</span>
                <span className="flex items-center gap-2 font-semibold">
                  <Avatar id={p.avatar(id)} size={28} />
                  {p.name(id)}
                </span>
              </li>
            );
          })}
        </ul>
        {Object.values(v.gained).some(Boolean) ? <Gained p={p} gained={v.gained} /> : <Note>{t('rps.draw')}</Note>}
      </Board>
    );
  return (
    <Board>
      <h2 className="text-center text-4xl">{t(v.mine ? 'rps.chosen' : 'rps.choose')}</h2>
      {!p.screen && (
        <div className="grid grid-cols-3 gap-3">
          {HANDS.map(([h, Icon, tone]) => (
            <button
              key={h}
              type="button"
              disabled={v.mine !== null || p.busy}
              aria-pressed={v.mine === h}
              onClick={() => void p.act({ type: 'throw', hand: h })}
              className={cx(
                'grid min-h-44 place-items-center content-center gap-3 rounded-tile border-b-8 text-night transition enabled:hover:-translate-y-1 active:translate-y-1',
                tone,
                v.mine && v.mine !== h && 'opacity-35',
              )}
            >
              <Icon className="size-16 sm:size-20" aria-hidden />
              <span className="font-display text-2xl">{t(`rps.${h}`)}</span>
            </button>
          ))}
        </div>
      )}
      <Progressed p={p} done={v.chosen} />
    </Board>
  );
}
