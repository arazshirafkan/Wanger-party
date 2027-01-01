import { useState } from 'react';
import { Delete, Lock, LockOpen } from 'lucide-react';
import { Avatar, Button, cx } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, Gained, NextButton, Note, Panel, Progressed, Stage, type GameProps } from './kit.tsx';

interface Marks {
  exact: number;
  near: number;
}
interface View {
  length: number;
  symbols: number;
  repeats: boolean;
  attempt: number;
  attempts: number;
  mine: (Marks & { code: string | null })[];
  iSolved: boolean;
  others: Record<string, Marks[]>;
  solved: Record<string, number>;
  secret: string | null;
  gained: Record<string, number>;
}
const TONES = [
  'bg-marigold',
  'bg-pool',
  'bg-persimmon',
  'bg-sky',
  'bg-lime',
  'bg-plum',
  'bg-rose',
  'bg-white',
  'bg-marigold-deep',
];

function Digit({ value, small }: { value: string | null; small?: boolean }) {
  const { n } = useT();
  return (
    <span
      className={cx(
        'grid place-items-center font-display text-night',
        small ? 'size-10 rounded-xl text-2xl' : 'size-14 rounded-2xl text-4xl',
        value ? `border-b-4 border-night/30 ${TONES[Number(value) - 1]}` : 'border-2 border-dashed border-muted',
      )}
    >
      {value && n(Number(value))}
    </span>
  );
}
/** Filled: right place. Hollow: wrong place. Shape and text carry it, not only colour. */
function Pegs({ marks, length }: { marks: Marks; length: number }) {
  const { t, n } = useT();
  return (
    <span
      role="img"
      aria-label={t('code.marks', { exact: n(marks.exact), near: n(marks.near) })}
      className="flex flex-wrap gap-1"
    >
      {Array.from({ length }, (_, i) => (
        <span
          key={i}
          className={cx(
            'size-3.5 rounded-full',
            i < marks.exact ? 'bg-ink' : i < marks.exact + marks.near ? 'border-3 border-ink' : 'scale-50 bg-line',
          )}
        />
      ))}
    </span>
  );
}

export default function CodeBreaking(p: GameProps<View>) {
  const { t, n } = useT();
  const { v, game } = p;
  // Kept per attempt, so a new attempt always starts from an empty row.
  const [draft, setDraft] = useState({ step: game.step, code: '' });
  const code = draft.step === game.step ? draft.code : '';
  const set = (next: string) => setDraft({ step: game.step, code: next });
  const guessing = !p.screen && game.phase === 'guessing' && p.myTurn;
  return (
    <Board>
      <Stage tone="bg-pool border-pool-deep" className="!py-5">
        {v.secret ? <LockOpen className="size-9" aria-hidden /> : <Lock className="size-9" aria-hidden />}
        <div dir="ltr" className="flex gap-2" data-testid="secret">
          {Array.from({ length: v.length }, (_, i) => (
            <Digit key={i} value={v.secret?.[i] ?? null} />
          ))}
        </div>
        <p className="font-semibold">
          {v.secret ? t('code.answer') : t('code.attempt', { attempt: n(v.attempt), total: n(v.attempts) })}
        </p>
      </Stage>
      {v.secret && (
        <>
          <Gained p={p} gained={v.gained} />
          <NextButton p={p} />
        </>
      )}
      {guessing && (
        <Panel title={t('code.yourGuess')}>
          <div dir="ltr" className="flex items-center justify-center gap-2" data-testid="guess">
            {Array.from({ length: v.length }, (_, i) => (
              <Digit key={i} value={code[i] ?? null} />
            ))}
          </div>
          <div dir="ltr" className="flex flex-wrap justify-center gap-2">
            {Array.from({ length: v.symbols }, (_, i) => String(i + 1)).map((d) => (
              <button
                key={d}
                type="button"
                aria-label={t('code.digit', { digit: n(Number(d)) })}
                disabled={code.length >= v.length || (!v.repeats && code.includes(d))}
                onClick={() => set(code + d)}
                className="rounded-2xl transition enabled:hover:-translate-y-0.5 disabled:opacity-30"
              >
                <Digit value={d} />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="secondary" disabled={!code} onClick={() => set(code.slice(0, -1))}>
              <Delete className="size-5" aria-hidden />
              {t('code.erase')}
            </Button>
            <Button
              disabled={code.length < v.length}
              loading={p.busy}
              onClick={() => void p.act({ type: 'guess', code })}
            >
              {t('code.try')}
            </Button>
          </div>
          <p className="text-center text-sm text-muted">{t(v.repeats ? 'code.repeats' : 'code.noRepeats')}</p>
        </Panel>
      )}
      {!p.screen && game.phase === 'guessing' && !p.myTurn && (
        <Note>{t(v.iSolved ? 'code.solved' : 'play.waitOthers')}</Note>
      )}
      <div className="grid items-start gap-4 md:grid-cols-2">
        {!p.screen && (
          <Panel title={t('code.board')}>
            {v.mine.length === 0 && <p className="text-muted">{t('code.howTo')}</p>}
            <ol className="grid gap-2" aria-label={t('code.board')}>
              {v.mine.map((row, i) => (
                <li key={i} className="flex items-center gap-3">
                  <span className="w-5 text-muted">{n(i + 1)}</span>
                  {row.code ? (
                    <>
                      <span dir="ltr" className="flex gap-1">
                        {[...row.code].map((d, j) => (
                          <Digit key={j} value={d} small />
                        ))}
                      </span>
                      <Pegs marks={row} length={v.length} />
                    </>
                  ) : (
                    <span className="text-muted">{t('code.missed')}</span>
                  )}
                </li>
              ))}
            </ol>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
              <span className="flex items-center gap-1.5">
                <span className="size-3.5 rounded-full bg-ink" aria-hidden /> {t('code.exact')}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-3.5 rounded-full border-3 border-ink" aria-hidden /> {t('code.near')}
              </span>
            </p>
          </Panel>
        )}
        {Object.keys(v.others).length > 0 && (
          <Panel title={t(p.screen ? 'play.progress' : 'code.others')}>
            <ul className="grid gap-3">
              {Object.entries(v.others).map(([id, rows]) => (
                <li key={id} className="flex items-center gap-3">
                  <Avatar id={p.avatar(id)} size={34} />
                  <span className="min-w-0 flex-1 truncate">{p.name(id)}</span>
                  {id in v.solved ? (
                    <span className="font-semibold">{t('code.solvedIn', { attempt: n(v.solved[id]!) })}</span>
                  ) : (
                    rows.length > 0 && <Pegs marks={rows.at(-1)!} length={v.length} />
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
      {game.phase === 'guessing' && (
        <Progressed
          p={p}
          done={game.players.filter((x) => x.active && !game.pending.includes(x.id)).map((x) => x.id)}
        />
      )}
    </Board>
  );
}
