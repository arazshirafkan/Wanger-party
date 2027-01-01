import { Heart } from 'lucide-react';
import { Avatar, Button, cx } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, Note, Panel, Stage, TextEntry, type GameProps } from './kit.tsx';

interface View {
  current: string;
  letter: string;
  words: { by: string; word: string; points: number; struck?: boolean }[];
  wordCount: number;
  maxWords: number;
  lives: Record<string, number>;
  eliminated: string[];
  open: boolean;
  minLength: number;
  challenges: number;
  iChallenged: boolean;
  lastEvent: { kind: 'timeout' | 'struck'; player: string } | null;
}
export default function WordChain(p: GameProps<View>) {
  const { t, n } = useT();
  const { v } = p;
  const last = v.words.at(-1);
  const out = v.eliminated.includes(p.me);
  return (
    <Board>
      <Stage tone="bg-marigold border-marigold-deep">
        <p className="font-semibold">
          {p.myTurn ? t('chain.yourTurn') : t('play.turnOf', { name: p.name(v.current) })}
        </p>
        <p
          key={`${v.letter}${v.wordCount}`}
          className="grid size-28 animate-pop place-items-center rounded-3xl border-b-8 border-line bg-white font-display text-7xl"
          aria-label={t('chain.letter', { letter: v.letter })}
        >
          {v.letter.toUpperCase()}
        </p>
        <p>{t('chain.minimum', { count: v.minLength })}</p>
      </Stage>
      {v.lastEvent && <Note>{t(`chain.${v.lastEvent.kind}`, { name: p.name(v.lastEvent.player) })}</Note>}
      {p.myTurn ? (
        <Panel>
          <TextEntry
            label={t('chain.word')}
            button={t('play.send')}
            maxLength={40}
            busy={p.busy}
            onSend={(word) => p.act({ type: 'word', word })}
          />
        </Panel>
      ) : (
        out && <Note>{t('play.youAreOut')}</Note>
      )}
      <ul className="flex flex-wrap justify-center gap-2">
        {p.game.players.map(({ id }) => (
          <li
            key={id}
            className={cx(
              'flex items-center gap-2 rounded-xl border-2 bg-surface py-1 ps-1 pe-3',
              id === v.current ? 'border-ink' : 'border-transparent',
              v.eliminated.includes(id) && 'opacity-50',
            )}
          >
            <Avatar id={p.avatar(id)} size={32} />
            {p.name(id)}
            <span className="flex items-center gap-0.5" aria-label={t('chain.lives', { count: v.lives[id] ?? 0 })}>
              {n(v.lives[id] ?? 0)}
              <Heart className="size-4 fill-persimmon text-persimmon-deep" aria-hidden />
            </span>
          </li>
        ))}
      </ul>
      <Panel title={t('chain.soFar', { count: v.wordCount, max: n(v.maxWords) })}>
        {v.words.length ? (
          <ol className="flex flex-wrap gap-2">
            {[...v.words].reverse().map((w, i) => (
              <li
                key={v.wordCount - i}
                className={cx(
                  'flex items-center gap-2 rounded-xl bg-sunken px-3 py-1.5',
                  w.struck && 'line-through opacity-60',
                )}
              >
                <bdi className="font-display text-xl">{w.word}</bdi>
                <span className="text-sm text-muted">
                  {p.name(w.by)} · {n(w.points)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted">{t('chain.none')}</p>
        )}
        {v.open && !p.screen && last && !last.struck && last.by !== p.me && !out && (
          <Button
            variant="secondary"
            className="justify-self-start"
            disabled={v.iChallenged}
            loading={p.busy}
            onClick={() => void p.act({ type: 'challenge' })}
          >
            {t('chain.challenge', { word: last.word })} {v.challenges > 0 && `(${n(v.challenges)})`}
          </Button>
        )}
      </Panel>
    </Board>
  );
}
