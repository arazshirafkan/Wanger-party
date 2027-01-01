import { useState } from 'react';
import { Avatar, Button, TextField } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, NextButton, Note, Panel, Progressed, Stage, type GameProps } from './kit.tsx';

interface View {
  player: string;
  prompt: string | null;
  answerMode: 'spoken' | 'typed';
  judging: 'vote' | 'host';
  answers: string[];
  voted: string[];
  myVote: boolean | null;
  success: boolean | null;
}
export default function FiveSecond(p: GameProps<View>) {
  const { t, n } = useT();
  const { v, game } = p;
  const mine = v.player === p.me;
  const [answers, setAnswers] = useState(['', '', '']);
  const canJudge =
    !p.screen && game.phase === 'judging' && (v.judging === 'host' ? p.isHost : !mine && v.myVote === null);
  return (
    <Board>
      <Stage tone="bg-persimmon border-persimmon-deep">
        <Avatar id={p.avatar(v.player)} size={72} />
        <p className="font-semibold">{mine ? t('play.yourTurn') : t('play.turnOf', { name: p.name(v.player) })}</p>
        <h2 dir="auto" className="max-w-xl text-4xl">
          {v.prompt ?? t('five.hidden')}
        </h2>
        {game.phase === 'answering' && (
          <p className="font-display text-7xl" aria-hidden>
            {n(p.secondsLeft ?? 0)}
          </p>
        )}
      </Stage>
      {game.phase === 'ready' &&
        (mine ? (
          <div className="grid justify-items-center gap-2">
            <Button size="lg" loading={p.busy} onClick={() => void p.act({ type: 'begin' })}>
              {t('five.begin')}
            </Button>
            <p className="text-muted">{t('five.beginHint')}</p>
          </div>
        ) : (
          <Note>{t('five.waitBegin')}</Note>
        ))}
      {game.phase === 'answering' &&
        mine &&
        (v.answerMode === 'typed' ? (
          <Panel>
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void p.act({ type: 'answer', answers });
              }}
            >
              {answers.map((a, i) => (
                <TextField
                  key={i}
                  label={t('five.answer', { index: n(i + 1) })}
                  dir="auto"
                  autoFocus={i === 0}
                  autoComplete="off"
                  maxLength={40}
                  value={a}
                  onChange={(e) => setAnswers(answers.map((x, j) => (j === i ? e.target.value : x)))}
                />
              ))}
              <Button type="submit" loading={p.busy}>
                {t('play.send')}
              </Button>
            </form>
          </Panel>
        ) : (
          <Button
            size="lg"
            className="justify-self-center"
            loading={p.busy}
            onClick={() => void p.act({ type: 'done' })}
          >
            {t('five.done')}
          </Button>
        ))}
      {v.answers.some(Boolean) && (
        <ul className="flex flex-wrap justify-center gap-2">
          {v.answers.filter(Boolean).map((a, i) => (
            <li key={i} dir="auto" className="rounded-xl bg-surface px-4 py-2 font-display text-2xl">
              {a}
            </li>
          ))}
        </ul>
      )}
      {canJudge ? (
        <Panel title={t('five.judge')}>
          <div className="grid grid-cols-2 gap-3">
            <Button
              size="lg"
              variant="secondary"
              disabled={p.busy}
              onClick={() => void p.act({ type: 'judge', ok: true })}
            >
              ✓ {t('five.counts')}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              disabled={p.busy}
              onClick={() => void p.act({ type: 'judge', ok: false })}
            >
              ✕ {t('five.fails')}
            </Button>
          </div>
        </Panel>
      ) : (
        game.phase === 'judging' && <Note>{t('five.beingJudged')}</Note>
      )}
      {game.phase === 'judging' && v.judging === 'vote' && (
        <Progressed
          p={p}
          done={v.voted}
          ids={game.players.filter((x) => x.active && x.id !== v.player).map((x) => x.id)}
        />
      )}
      {game.phase === 'result' && (
        <>
          <Stage tone={v.success ? 'bg-pool border-pool-deep' : 'bg-sky border-sky-deep'}>
            <h2 className="text-4xl">{t(v.success ? 'five.success' : 'five.failure')}</h2>
          </Stage>
          <NextButton p={p} also={mine} />
        </>
      )}
    </Board>
  );
}
