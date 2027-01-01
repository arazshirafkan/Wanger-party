import { Avatar, cx } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, NextButton, Note, Progressed, type GameProps } from './kit.tsx';

interface View {
  options: string[];
  mine: 0 | 1 | null;
  voted: string[];
  anonymous: boolean;
  counts: [number, number] | null;
  votes: Record<string, 0 | 1> | null;
}
export default function WouldYouRather(p: GameProps<View>) {
  const { t, n } = useT();
  const { v } = p;
  const total = v.counts ? v.counts[0] + v.counts[1] : 0;
  return (
    <Board>
      <h2 className="text-center text-4xl">{t('wyr.title')}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {([0, 1] as const).map((i) => {
          const share = v.counts && total ? v.counts[i] / total : 0;
          return (
            <button
              key={i}
              type="button"
              disabled={p.screen || v.mine !== null || v.counts !== null || p.busy}
              aria-pressed={v.mine === i}
              onClick={() => void p.act({ type: 'vote', option: i })}
              className={cx(
                'grid min-h-52 content-center justify-items-center gap-3 rounded-tile border-b-8 p-5 text-center text-night transition active:translate-y-0.5',
                i === 0 ? 'border-plum-deep bg-plum' : 'border-pool-deep bg-pool',
                v.mine !== null && v.mine !== i && 'opacity-60',
              )}
            >
              <span dir="auto" className="font-display text-3xl">
                {v.options[i]}
              </span>
              {v.mine === i && <span className="font-semibold">✓ {t('wyr.yours')}</span>}
              {v.counts && (
                <span className="font-display text-4xl">
                  {n(share, { style: 'percent' })} <span className="text-lg">({n(v.counts[i])})</span>
                </span>
              )}
              {v.votes && (
                <span className="flex flex-wrap justify-center gap-1">
                  {Object.entries(v.votes)
                    .filter(([, x]) => x === i)
                    .map(([id]) => (
                      <Avatar key={id} id={p.avatar(id)} size={34} label={p.name(id)} />
                    ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {v.counts ? <NextButton p={p} /> : <Progressed p={p} done={v.voted} />}
      {v.anonymous && <Note>{t('wyr.anonymous')}</Note>}
    </Board>
  );
}
