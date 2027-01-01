import { useState } from 'react';
import { Avatar, Button, TextField } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, Gained, NextButton, Note, Option, Panel, Progressed, Stage, type GameProps } from './kit.tsx';

interface View {
  submitted: string[];
  mine: { statements: string[]; lie: number } | null;
  subject: string | null;
  statements: string[];
  myVote: number | null;
  voted: string[];
  lie: number | null;
  votes: Record<string, number> | null;
  gained: Record<string, number>;
  left: number;
}
export default function TruthOrLie(p: GameProps<View>) {
  const { t } = useT();
  const { v, game } = p;
  const [text, setText] = useState(['', '', '']);
  if (game.phase === 'writing')
    return (
      <Board>
        <Stage tone="bg-rose border-rose-deep">
          <h2 className="text-3xl">{t('tol.write')}</h2>
          <p>{t('tol.writeHint')}</p>
        </Stage>
        {p.screen ? null : v.mine ? (
          <Note>{t('play.waitOthers')}</Note>
        ) : (
          <Panel>
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                void p.act({ type: 'write', truths: [text[0], text[1]], lie: text[2] });
              }}
            >
              {['tol.truth1', 'tol.truth2', 'tol.lie'].map((k, i) => (
                <TextField
                  key={k}
                  label={t(k)}
                  dir="auto"
                  maxLength={120}
                  autoComplete="off"
                  value={text[i]}
                  onChange={(e) => setText(text.map((x, j) => (j === i ? e.target.value : x)))}
                />
              ))}
              <Button type="submit" loading={p.busy} disabled={text.some((x) => x.trim().length < 3)}>
                {t('play.send')}
              </Button>
            </form>
          </Panel>
        )}
        <Progressed p={p} done={v.submitted} />
      </Board>
    );
  const subject = v.subject!;
  const isMe = subject === p.me;
  const open = v.lie !== null;
  return (
    <Board>
      <Stage tone="bg-rose border-rose-deep">
        <Avatar id={p.avatar(subject)} size={72} />
        <h2 className="text-3xl">{isMe ? t('tol.yourTurn') : t('tol.whichLie', { name: p.name(subject) })}</h2>
      </Stage>
      <div className="grid gap-3">
        {v.statements.map((s, i) => (
          <div key={i} className="grid gap-1">
            <Option
              selected={v.myVote === i}
              disabled={isMe || v.myVote !== null || open || p.busy}
              onClick={() => void p.act({ type: 'vote', index: i })}
              mark={open && i === v.lie ? 'wrong' : open ? 'right' : undefined}
            >
              {s}
            </Option>
            {open && (
              <p className="flex flex-wrap items-center gap-1 px-2 text-sm">
                <strong>{t(i === v.lie ? 'tol.wasLie' : 'tol.wasTrue')}</strong>
                {Object.entries(v.votes ?? {})
                  .filter(([, x]) => x === i)
                  .map(([id]) => (
                    <Avatar key={id} id={p.avatar(id)} size={26} label={p.name(id)} />
                  ))}
              </p>
            )}
          </div>
        ))}
      </div>
      {open ? (
        <>
          <Gained p={p} gained={v.gained} />
          <NextButton p={p} also={isMe} />
        </>
      ) : (
        <Progressed
          p={p}
          done={v.voted}
          ids={game.players.filter((x) => x.active && x.id !== subject).map((x) => x.id)}
        />
      )}
    </Board>
  );
}
