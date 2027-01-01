import { useEffect, useRef, useState } from 'react';
import { Music, Play, Square } from 'lucide-react';
import { Avatar, Button, TextField } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { playMelody } from '../lib/sound.ts';
import {
  Board,
  Gained,
  NextButton,
  Note,
  Option,
  Panel,
  Progressed,
  Stage,
  TextEntry,
  type GameProps,
} from './kit.tsx';

interface View {
  source: 'melodies' | 'dj';
  dj: string | null;
  melody: { tempo: number; notes: string } | null;
  choices: string[];
  ideas: { title: string; artist: string }[];
  solved: string[];
  iSolved: boolean;
  triesLeft: number;
  song: { title: string; artist: string } | null;
  gained: Record<string, number>;
}
export default function GuessTheSong(p: GameProps<View>) {
  const { t } = useT();
  const { v, game } = p;
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [picked, setPicked] = useState<{ round: number; text: string } | null>(null);
  const isDj = v.dj === p.me;
  const canGuess = !p.screen && game.phase === 'listening' && !isDj && !v.iSolved && v.triesLeft > 0;
  const guess = async (text: string) => {
    setPicked({ round: game.round, text });
    return p.act({ type: 'guess', text });
  };
  return (
    <Board>
      <Stage tone="bg-lime border-lime-deep">
        {game.phase === 'reveal' && v.song ? (
          <>
            <Music className="size-12" aria-hidden />
            <h2 dir="auto" className="text-4xl">
              {v.song.title}
            </h2>
            {v.song.artist && <p dir="auto">{v.song.artist}</p>}
          </>
        ) : v.melody ? (
          <Player key={game.round} melody={v.melody} />
        ) : (
          <>
            <Avatar id={p.avatar(v.dj ?? '')} size={80} />
            <h2 className="text-3xl">{isDj ? t('song.youAreDj') : t('song.dj', { name: p.name(v.dj ?? '') })}</h2>
            <p>{t(isDj ? 'song.djHint' : 'song.listen')}</p>
          </>
        )}
      </Stage>
      {game.phase === 'loading' && isDj && (
        <Panel>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void p.act({ type: 'load', title, artist }).then((ok) => {
                if (!ok) return;
                setTitle('');
                setArtist('');
              });
            }}
          >
            {v.ideas.length > 0 && (
              <div className="grid gap-2">
                <p className="font-semibold">{t('song.ideas')}</p>
                <div className="flex flex-wrap gap-2">
                  {v.ideas.map((x) => (
                    <Button
                      key={x.title}
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setTitle(x.title);
                        setArtist(x.artist);
                      }}
                    >
                      <bdi>{x.title}</bdi>
                    </Button>
                  ))}
                </div>
              </div>
            )}
            <TextField
              label={t('song.title')}
              dir="auto"
              maxLength={60}
              autoComplete="off"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <TextField
              label={t('song.artist')}
              dir="auto"
              maxLength={60}
              autoComplete="off"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
            />
            <Button type="submit" loading={p.busy} disabled={!title.trim()}>
              {t('song.startRound')}
            </Button>
          </form>
        </Panel>
      )}
      {game.phase !== 'loading' && v.choices.length > 0 && !isDj && (
        <div className="grid gap-3 sm:grid-cols-2">
          {v.choices.map((c) => {
            const mine = picked?.round === game.round && picked.text === c;
            return (
              <Option
                key={c}
                disabled={!canGuess || p.busy}
                selected={mine}
                onClick={() => void guess(c)}
                mark={
                  game.phase === 'reveal' ? (c === v.song?.title ? 'right' : mine ? 'wrong' : undefined) : undefined
                }
              >
                {c}
              </Option>
            );
          })}
        </div>
      )}
      {canGuess && !v.choices.length && (
        <Panel>
          <TextEntry label={t('song.guess')} button={t('play.guess')} maxLength={80} busy={p.busy} onSend={guess} />
          <p className="text-sm text-muted">{t('song.tries', { count: v.triesLeft })}</p>
        </Panel>
      )}
      {game.phase === 'listening' && v.iSolved && <Note>{t('song.solved')}</Note>}
      {game.phase === 'listening' && !v.iSolved && !isDj && !p.screen && v.triesLeft < 1 && (
        <Note>{t('song.noTries')}</Note>
      )}
      {game.phase === 'reveal' ? (
        <>
          <Gained p={p} gained={v.gained} />
          <NextButton p={p} also={isDj} />
        </>
      ) : (
        game.phase === 'listening' && (
          <Progressed
            p={p}
            done={v.solved}
            ids={game.players.filter((x) => x.active && x.id !== v.dj).map((x) => x.id)}
          />
        )
      )}
    </Board>
  );
}
function Player({ melody }: { melody: { tempo: number; notes: string } }) {
  const { t } = useT();
  const [playing, setPlaying] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const toggle = () => {
    if (playing) {
      stop.current?.();
      stop.current = null;
      return setPlaying(false);
    }
    setPlaying(true);
    stop.current = playMelody(melody.notes, melody.tempo, () => {
      stop.current = null;
      setPlaying(false);
    });
  };
  return (
    <>
      <h2 className="text-3xl">{t('song.which')}</h2>
      <button
        type="button"
        onClick={toggle}
        aria-label={t(playing ? 'song.stop' : 'song.play')}
        className="grid size-32 place-items-center rounded-full border-b-8 border-black bg-night text-lime transition active:translate-y-1"
      >
        {playing ? <Square className="size-12" /> : <Play className="size-14 translate-x-1" />}
      </button>
      <p>{t('song.playHint')}</p>
    </>
  );
}
