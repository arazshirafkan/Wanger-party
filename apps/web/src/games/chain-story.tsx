import { useEffect, useRef, useState } from 'react';
import { BookOpen, Feather, Heart } from 'lucide-react';
import { Avatar, Button, cx } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, Gained, NextButton, Note, Panel, Progressed, Stage, type GameProps } from './kit.tsx';

interface View {
  turn: number;
  turns: number;
  written: string[];
  peek: 'last' | 'all';
  sheet: string[];
  word: string | null;
  draft: string;
  story: { text: string; by: string | null; mine: boolean }[];
  canVote: boolean;
  myVote: number | null;
  voted: string[];
  votes: Record<string, number> | null;
  gained: Record<string, number>;
}
const MAX = 200;
const SAVE_MS = 700;

export default function ChainStory(p: GameProps<View>) {
  const { t, n } = useT();
  const { v, game } = p;
  if (game.phase === 'writing')
    return (
      <Board>
        <Stage tone="bg-plum border-plum-deep">
          <Feather className="size-10" aria-hidden />
          <p className="font-semibold">{t('story.line', { line: n(v.turn), total: n(v.turns) })}</p>
          {p.screen ? (
            <h2 className="text-4xl">{t('story.writing')}</h2>
          ) : (
            v.sheet.map((line, i) => (
              <p key={i} dir="auto" className="max-w-2xl text-xl break-words" data-testid="sheet">
                {line}
              </p>
            ))
          )}
        </Stage>
        {!p.screen && (p.myTurn ? <Write key={game.step} p={p} /> : <Note>{t('play.waitOthers')}</Note>)}
        <Progressed p={p} done={v.written} />
      </Board>
    );
  const reading = game.phase === 'reading';
  return (
    <Board>
      <Stage tone="bg-plum border-plum-deep" className="!py-5">
        <BookOpen className="size-10" aria-hidden />
        <h2 className="text-3xl">{t('story.title', { story: n(game.round), total: n(game.totalRounds) })}</h2>
        {reading && <p>{t('story.vote')}</p>}
      </Stage>
      <ol className="grid gap-2" aria-label={t('story.lines')}>
        {v.story.map((line, i) => {
          const body = (
            <span dir="auto" className="min-w-0 flex-1 text-start text-lg break-words">
              {line.text}
            </span>
          );
          const choosable = reading && v.canVote && !p.screen && !line.mine && i > 0 && v.myVote === null;
          const style = cx(
            'flex min-h-14 w-full items-center gap-3 rounded-2xl border-b-4 px-4 py-2',
            v.myVote === i ? 'border-marigold-deep bg-marigold text-night' : 'border-edge bg-surface',
          );
          return (
            <li key={i}>
              {choosable ? (
                <button
                  type="button"
                  aria-pressed={false}
                  disabled={p.busy}
                  onClick={() => void p.act({ type: 'vote', line: i })}
                  className={cx(style, 'hover:-translate-y-0.5')}
                >
                  {body}
                  <Heart className="size-5 shrink-0" aria-hidden />
                </button>
              ) : (
                <div className={style}>
                  {line.by && <Avatar id={p.avatar(line.by)} size={34} />}
                  {body}
                  {line.by && <span className="shrink-0 text-sm">{p.name(line.by)}</span>}
                  {reading && line.mine && <span className="shrink-0 text-sm text-muted">{t('story.mine')}</span>}
                  {v.votes?.[i] && (
                    <span className="flex shrink-0 items-center gap-1 font-display text-xl">
                      <Heart className="size-5 fill-current" aria-hidden />
                      <span aria-label={t('story.votes', { count: v.votes[i] })}>{n(v.votes[i])}</span>
                    </span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {reading ? (
        <>
          {!p.screen && v.myVote !== null && <Note>{t('play.waitOthers')}</Note>}
          <Progressed p={p} done={v.voted} />
        </>
      ) : (
        <>
          <Gained p={p} gained={v.gained} />
          <NextButton p={p} />
        </>
      )}
    </Board>
  );
}

function Write({ p }: { p: GameProps<View> }) {
  const { t, n } = useT();
  const { v } = p;
  const [text, setText] = useState(v.draft);
  const { stream } = p;
  const latest = useRef(stream);
  latest.current = stream;
  const first = useRef(true);
  // A half-written line reaches the server too, so running out of time does not lose it.
  useEffect(() => {
    if (first.current) return void (first.current = false);
    const timer = setTimeout(() => void latest.current({ type: 'save', text }).catch(() => undefined), SAVE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <Panel>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void p.act({ type: 'write', text });
        }}
      >
        <label className="grid gap-2 font-semibold">
          {t('story.next')}
          <textarea
            dir="auto"
            rows={3}
            autoFocus
            maxLength={MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full resize-none rounded-2xl border-2 border-line bg-bg p-3 text-lg font-normal"
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted">
            {v.word && (
              <>
                {t('story.word')} <strong className="text-ink">{v.word}</strong>
              </>
            )}
          </p>
          <span className="text-sm text-muted">{n(MAX - text.length)}</span>
        </div>
        <Button type="submit" size="lg" loading={p.busy} disabled={text.trim().length < 3}>
          {t('story.pass')}
        </Button>
      </form>
    </Panel>
  );
}
