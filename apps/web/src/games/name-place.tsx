import { useEffect, useRef, useState } from 'react';
import { Avatar, Badge, Button, cx, TextField } from '@wanger/ui';
import { firstLetter } from '@wanger/shared';
import { ROUND_LETTERS } from '@wanger/game-engine/letters';
import { useT } from '../lib/i18n.ts';
import { Board, NextButton, Note, Panel, Progressed, Stage, type GameProps } from './kit.tsx';

type Verdict = 'ok' | 'duplicate' | 'wrong-letter' | 'rejected' | 'empty';
interface View {
  letter: string;
  picker: string;
  usedLetters: string[];
  columns: string[];
  done: string[];
  judging: 'vote' | 'host' | 'auto';
  mine: Record<string, string>;
  answers: Record<string, Record<string, string>> | null;
  verdicts: Record<string, Verdict> | null;
  myRejects: string[];
  reviewed: string[];
  points: Record<string, Record<string, number>> | null;
}
const SAVE_MS = 700;

export default function NamePlace(p: GameProps<View>) {
  const { t } = useT();
  const { v, game } = p;
  if (game.phase === 'letter') return <PickLetter p={p} />;
  return (
    <Board>
      <Stage tone="bg-marigold border-marigold-deep" className="!py-4">
        <p
          className="grid size-24 animate-pop place-items-center rounded-3xl border-b-8 border-line bg-white font-display text-6xl"
          data-testid="letter"
        >
          {v.letter.toUpperCase()}
        </p>
        <p className="font-semibold">{t('npat.letter', { letter: v.letter.toUpperCase() })}</p>
      </Stage>
      {game.phase === 'writing' ? <Write key={game.round} p={p} /> : <Review p={p} />}
    </Board>
  );
}

function PickLetter({ p }: { p: GameProps<View> }) {
  const { t } = useT();
  const { v } = p;
  // The room's content language decides the alphabet, not the interface language.
  const letters = ROUND_LETTERS[p.locale];
  return (
    <Board>
      <Stage tone="bg-marigold border-marigold-deep">
        <h2 className="text-3xl">
          {v.picker === p.me ? t('npat.pick') : t('npat.picking', { name: p.name(v.picker) })}
        </h2>
      </Stage>
      {v.picker === p.me && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-2">
          {letters.map((l) => (
            <button
              key={l}
              type="button"
              disabled={p.busy || v.usedLetters.includes(l)}
              onClick={() => void p.act({ type: 'letter', letter: l })}
              className="grid aspect-square place-items-center rounded-2xl border-b-4 border-line bg-surface font-display text-3xl enabled:hover:bg-sunken disabled:opacity-35"
            >
              {l}
            </button>
          ))}
        </div>
      )}
    </Board>
  );
}
const useColumn = () => {
  const { t } = useT();
  return (c: string) => (c.startsWith('custom:') ? c.slice(7) : t(`option.${c}`));
};

function Write({ p }: { p: GameProps<View> }) {
  const { t } = useT();
  const { v } = p;
  const column = useColumn();
  const [answers, setAnswers] = useState(v.mine);
  const done = v.done.includes(p.me);
  const { stream } = p;
  const latest = useRef(stream);
  latest.current = stream;
  // Drafts reach the server while typing, so running out of time loses nothing.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    if (done) return;
    const timer = setTimeout(() => void latest.current({ type: 'save', answers }).catch(() => undefined), SAVE_MS);
    return () => clearTimeout(timer);
  }, [answers, done]);
  const filled = v.columns.every((c) => answers[c]?.trim());
  return (
    <>
      {p.screen ? null : done ? (
        <Note>{t('play.waitOthers')}</Note>
      ) : (
        <Panel>
          <form
            className="grid gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void p.act({ type: 'submit', answers });
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {v.columns.map((c, i) => {
                const value = answers[c] ?? '';
                const wrong = value.trim() !== '' && firstLetter(value) !== firstLetter(v.letter);
                return (
                  <TextField
                    key={c}
                    label={column(c)}
                    dir="auto"
                    autoFocus={i === 0}
                    autoComplete="off"
                    maxLength={40}
                    value={value}
                    onChange={(e) => setAnswers({ ...answers, [c]: e.target.value })}
                    error={wrong ? t('npat.wrongLetter', { letter: v.letter.toUpperCase() }) : null}
                  />
                );
              })}
            </div>
            <Button type="submit" size="lg" loading={p.busy}>
              {t(filled ? 'npat.finish' : 'npat.finishEarly')}
            </Button>
          </form>
        </Panel>
      )}
      <Progressed p={p} done={v.done} />
    </>
  );
}

function Review({ p }: { p: GameProps<View> }) {
  const { t, n } = useT();
  const { v, game } = p;
  const column = useColumn();
  const reviewing = game.phase === 'review';
  const canJudge =
    reviewing && (v.judging === 'host' ? p.isHost : !v.reviewed.includes(p.me) && p.game.pending.includes(p.me));
  const ids = Object.keys(v.answers ?? {});
  return (
    <>
      {reviewing && (
        <Note>{t(v.judging === 'host' ? (p.isHost ? 'npat.hostJudges' : 'npat.hostIsJudging') : 'npat.review')}</Note>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {v.columns.map((c) => (
          <Panel key={c} title={column(c)}>
            <ul className="grid gap-2">
              {ids.map((id) => {
                const key = `${id}|${c}`;
                const answer = v.answers![id]?.[c] ?? '';
                const verdict = v.verdicts![key] ?? 'empty';
                const rejected = v.myRejects.includes(key);
                const points = v.points?.[id]?.[c];
                return (
                  <li key={id} className="flex min-h-12 items-center gap-2">
                    <Avatar id={p.avatar(id)} size={32} label={p.name(id)} />
                    <span
                      dir="auto"
                      className={cx(
                        'min-w-0 flex-1 truncate text-lg',
                        ['rejected', 'wrong-letter'].includes(verdict) && 'line-through opacity-60',
                      )}
                    >
                      {answer || '–'}
                    </span>
                    {verdict !== 'ok' && verdict !== 'empty' && (
                      <Badge tone={verdict === 'duplicate' ? 'warn' : 'bad'}>{t(`npat.verdict.${verdict}`)}</Badge>
                    )}
                    {points !== undefined && (
                      <span className="font-display text-xl">{n(points, { signDisplay: 'exceptZero' })}</span>
                    )}
                    {canJudge && answer && (id !== p.me || v.judging === 'host') && verdict !== 'wrong-letter' && (
                      <Button
                        size="sm"
                        variant={rejected ? 'danger' : 'quiet'}
                        aria-pressed={rejected}
                        disabled={p.busy}
                        onClick={() => void p.act({ type: 'reject', playerId: id, column: c })}
                      >
                        {t(rejected ? 'npat.rejected' : 'npat.reject')}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>
        ))}
      </div>
      {canJudge && (
        <Button
          size="lg"
          className="justify-self-center"
          loading={p.busy}
          onClick={() => void p.act({ type: 'reviewed' })}
        >
          {t('npat.reviewed')}
        </Button>
      )}
      {reviewing && v.judging !== 'host' && <Progressed p={p} done={v.reviewed} />}
      {game.phase === 'summary' && <NextButton p={p} />}
    </>
  );
}
