import { Avatar, Badge, Button, cx } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { TEAM_TILE } from '../room/commands.ts';
import { Board, NextButton, Note, Panel, Stage, type GameProps } from './kit.tsx';

interface View {
  actor: string;
  team: number;
  prompt: { text: string; category: string } | null;
  refereePrompt: string | null;
  turn: { text: string; result: 'correct' | 'passed' | 'missed' }[];
  passesLeft: number;
}
const MARK = { correct: '✓', passed: '»', missed: '✕' } as const;
export default function Charades(p: GameProps<View>) {
  const { t, n, topic } = useT();
  const { v, game } = p;
  const acting = v.actor === p.me;
  const teamName = t('room.team', { team: n(v.team + 1) });
  return (
    <Board>
      <Stage tone={TEAM_TILE[v.team]}>
        <p className="font-semibold">{teamName}</p>
        {game.phase === 'acting' && v.prompt ? (
          <>
            <p>{topic(v.prompt.category)}</p>
            <h2 dir="auto" className="text-5xl" data-testid="prompt">
              {v.prompt.text}
            </h2>
            <p>{t('charades.noTalking')}</p>
          </>
        ) : (
          <>
            <Avatar id={p.avatar(v.actor)} size={84} />
            <h2 className="text-4xl">
              {acting && game.phase === 'ready' ? t('charades.youAct') : t('charades.acts', { name: p.name(v.actor) })}
            </h2>
          </>
        )}
        {v.refereePrompt && (
          <p className="rounded-xl bg-white/60 px-4 py-2">
            {t('charades.referee')} <strong dir="auto">{v.refereePrompt}</strong>
          </p>
        )}
      </Stage>
      {game.phase === 'ready' &&
        (acting ? (
          <Button
            size="lg"
            className="justify-self-center"
            loading={p.busy}
            onClick={() => void p.act({ type: 'begin' })}
          >
            {t('charades.begin')}
          </Button>
        ) : (
          !p.screen && <Note>{t(p.teamOf(p.me) === v.team ? 'charades.getReadyGuess' : 'charades.rivalsReady')}</Note>
        ))}
      {game.phase === 'acting' &&
        (acting ? (
          <div className="grid grid-cols-2 gap-3">
            <Button size="lg" disabled={p.busy} onClick={() => void p.act({ type: 'correct' })}>
              ✓ {t('charades.correct')}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              disabled={p.busy || v.passesLeft <= 0}
              onClick={() => void p.act({ type: 'pass' })}
            >
              {t('charades.pass', { count: v.passesLeft })}
            </Button>
          </div>
        ) : (
          <Note>{t(p.screen || p.teamOf(p.me) === v.team ? 'charades.guessAloud' : 'charades.watchRivals')}</Note>
        ))}
      {v.turn.length > 0 && (
        <Panel title={t('charades.thisTurn')}>
          <ul className="grid gap-2">
            {v.turn.map((x, i) => (
              <li key={i} className="flex min-h-11 items-center gap-3">
                <Badge tone={x.result === 'correct' ? 'good' : 'neutral'}>
                  <span aria-hidden>{MARK[x.result]}</span>
                  {t(`charades.${x.result}Mark`)}
                </Badge>
                <span dir="auto" className={cx('flex-1 font-semibold')}>
                  {x.text}
                </span>
                {game.phase === 'turn-end' && p.isHost && x.result !== 'passed' && (
                  <Button
                    size="sm"
                    variant="quiet"
                    disabled={p.busy}
                    onClick={() => void p.act({ type: 'toggle', index: i })}
                  >
                    {t('charades.fix')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {game.phase === 'turn-end' && <NextButton p={p} />}
      <ul className="flex flex-wrap justify-center gap-2">
        {Object.entries(game.teamScores ?? {}).map(([id, score]) => (
          <li
            key={id}
            className={cx('rounded-xl border-b-4 px-4 py-2 font-semibold text-night', TEAM_TILE[Number(id)])}
          >
            {t('room.team', { team: n(Number(id) + 1) })}: <span className="font-display text-xl">{n(score)}</span>
          </li>
        ))}
      </ul>
    </Board>
  );
}
