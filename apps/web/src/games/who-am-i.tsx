import { Avatar, Button, cx } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, Note, Option, Panel, Stage, TextEntry, type GameProps } from './kit.tsx';
import { QuestionLog } from './twenty-questions.tsx';

interface View {
  current: string;
  characters: Record<string, { text: string; category: string } | null>;
  entries: { by: string; kind: string; text: string; reply: string | null }[];
  myVote: string | null;
  voted: string[];
  solved: string[];
  cluesLeft: number;
  turnsLeft: number;
}
export default function WhoAmI(p: GameProps<View>) {
  const { t } = useT();
  const { v, game } = p;
  const question = v.entries.at(-1);
  return (
    <Board>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Object.entries(v.characters).map(([id, c]) => (
          <li
            key={id}
            className={cx(
              'grid justify-items-center gap-1 rounded-tile border-b-4 p-3 text-center',
              id === v.current ? 'border-marigold-deep bg-marigold text-night' : 'border-edge bg-surface',
            )}
          >
            <span
              dir="auto"
              className="grid min-h-14 w-full place-items-center rounded-xl bg-white px-2 font-display text-xl text-night"
            >
              {c ? c.text : '?'}
            </span>
            <Avatar id={p.avatar(id)} size={56} />
            <span className="font-semibold">
              {p.name(id)}
              {v.solved.includes(id) && ` ✓ ${t('who.solved')}`}
            </span>
          </li>
        ))}
      </ul>
      {game.phase === 'turn' &&
        (p.myTurn ? (
          <Panel title={t('who.yourTurn')}>
            <p className="text-muted">{t('who.turnsLeft', { count: v.turnsLeft })}</p>
            <TextEntry
              label={t('tq.question')}
              button={t('tq.ask')}
              maxLength={120}
              busy={p.busy}
              onSend={(text) => p.act({ type: 'ask', text })}
            />
            <TextEntry
              label={t('who.iAm')}
              button={t('play.guess')}
              maxLength={60}
              busy={p.busy}
              variant="secondary"
              onSend={(text) => p.act({ type: 'guess', text })}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                disabled={p.busy || v.cluesLeft < 1}
                onClick={() => void p.act({ type: 'clue' })}
              >
                {t('who.clue', { count: v.cluesLeft })}
              </Button>
              <Button variant="quiet" disabled={p.busy} onClick={() => void p.act({ type: 'pass' })}>
                {t('who.pass')}
              </Button>
            </div>
          </Panel>
        ) : (
          <Note>{t('play.turnOf', { name: p.name(v.current) })}</Note>
        ))}
      {game.phase === 'answering' && question && (
        <Stage tone="bg-sky border-sky-deep">
          <p>{t('who.asks', { name: p.name(v.current) })}</p>
          <h2 dir="auto" className="text-3xl">
            {question.text}
          </h2>
          {v.current === p.me ? (
            <p>{t('play.waitOthers')}</p>
          ) : v.myVote ? (
            <p className="font-semibold">{t('play.youAnswered', { answer: t(`reply.${v.myVote}`) })}</p>
          ) : p.screen ? null : (
            <div className="grid w-full max-w-lg grid-cols-3 gap-2 text-ink">
              {(['yes', 'no', 'maybe'] as const).map((reply) => (
                <Option key={reply} disabled={p.busy} onClick={() => void p.act({ type: 'reply', reply })}>
                  {t(`reply.${reply}`)}
                </Option>
              ))}
            </div>
          )}
        </Stage>
      )}
      <QuestionLog p={p} entries={v.entries} />
    </Board>
  );
}
