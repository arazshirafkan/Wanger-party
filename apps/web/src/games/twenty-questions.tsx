import { useState } from 'react';
import { Avatar, Badge, Button, Choices, TextField } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, NextButton, Note, Option, Panel, Stage, TextEntry, type GameProps } from './kit.tsx';

interface View {
  keeper: string;
  asker: string;
  isKeeper: boolean;
  secretFrom: 'deck' | 'player';
  topics: string[];
  options: { text: string; category: string }[];
  category: string | null;
  secret: string | null;
  entries: { by: string; kind: 'question' | 'guess'; text: string; reply: string | null }[];
  left: number;
  solvedBy: string | null;
}
export default function TwentyQuestions(p: GameProps<View>) {
  const { t, n, topic } = useT();
  const { v, game } = p;
  const [text, setText] = useState('');
  const [category, setCategory] = useState(v.topics[0] ?? 'animal');
  const last = v.entries.at(-1);
  return (
    <Board>
      <Stage tone="bg-pool border-pool-deep">
        {game.phase === 'reveal' ? (
          <>
            <p>{t('tq.itWas')}</p>
            <h2 dir="auto" className="text-5xl">
              {v.secret}
            </h2>
            <p className="font-semibold">
              {v.solvedBy ? t('tq.solvedBy', { name: p.name(v.solvedBy) }) : t('tq.unsolved')}
            </p>
          </>
        ) : (
          <>
            <p className="font-semibold">
              {t('tq.keeper', { name: p.name(v.keeper) })}
              {v.category && ` · ${topic(v.category)}`}
            </p>
            <p className="font-display text-6xl" aria-hidden>
              {n(v.left)}
            </p>
            <p>{t('tq.left', { count: v.left })}</p>
            {v.isKeeper && v.secret && (
              <p className="rounded-xl bg-white/60 px-4 py-2">
                {t('tq.yourSecret')} <strong dir="auto">{v.secret}</strong>
              </p>
            )}
          </>
        )}
      </Stage>

      {game.phase === 'choosing' &&
        (!v.isKeeper ? (
          <Note>{t('tq.choosing', { name: p.name(v.keeper) })}</Note>
        ) : v.secretFrom === 'deck' ? (
          <Panel title={t('tq.pick')}>
            <div className="grid gap-3 sm:grid-cols-3">
              {v.options.map((o, i) => (
                <Option key={o.text} disabled={p.busy} onClick={() => void p.act({ type: 'choose', index: i })}>
                  {o.text}
                </Option>
              ))}
            </div>
          </Panel>
        ) : (
          <Panel title={t('tq.writeSecret')}>
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                void p.act({ type: 'secret', text, category });
              }}
            >
              <TextField
                label={t('tq.secret')}
                dir="auto"
                maxLength={40}
                autoComplete="off"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <Choices
                label={t('tq.kind')}
                value={category}
                onChange={setCategory}
                options={v.topics.map((x) => [x, t(`option.${x}`)])}
              />
              <Button type="submit" loading={p.busy} disabled={text.trim().length < 2}>
                {t('play.send')}
              </Button>
            </form>
          </Panel>
        ))}

      {game.phase === 'asking' &&
        (p.myTurn ? (
          <Panel title={t('play.yourTurn')}>
            <TextEntry
              label={t('tq.question')}
              button={t('tq.ask')}
              maxLength={120}
              busy={p.busy}
              onSend={(x) => p.act({ type: 'ask', text: x })}
            />
            <TextEntry
              label={t('tq.guess')}
              button={t('play.guess')}
              maxLength={60}
              busy={p.busy}
              variant="secondary"
              onSend={(x) => p.act({ type: 'guess', text: x })}
            />
          </Panel>
        ) : (
          <Note>{t('play.turnOf', { name: p.name(v.asker) })}</Note>
        ))}

      {(game.phase === 'answering' || game.phase === 'judging') && last && (
        <Panel>
          <p className="flex items-center gap-3 text-xl">
            <Avatar id={p.avatar(last.by)} size={40} />
            <strong dir="auto">{last.text}</strong>
          </p>
          {!v.isKeeper ? (
            <p className="text-muted">{t('tq.waitAnswer', { name: p.name(v.keeper) })}</p>
          ) : game.phase === 'answering' ? (
            <div className="grid grid-cols-3 gap-2">
              {(['yes', 'no', 'sometimes'] as const).map((reply) => (
                <Option key={reply} disabled={p.busy} onClick={() => void p.act({ type: 'reply', reply })}>
                  {t(`reply.${reply}`)}
                </Option>
              ))}
            </div>
          ) : (
            <>
              <p>{t('tq.isItRight')}</p>
              <div className="grid grid-cols-2 gap-2">
                <Option disabled={p.busy} onClick={() => void p.act({ type: 'judge', correct: true })}>
                  {t('reply.yes')}
                </Option>
                <Option disabled={p.busy} onClick={() => void p.act({ type: 'judge', correct: false })}>
                  {t('reply.no')}
                </Option>
              </div>
            </>
          )}
        </Panel>
      )}
      {game.phase === 'reveal' && <NextButton p={p} />}
      <QuestionLog p={p} entries={v.entries} />
    </Board>
  );
}
/** Shared with Who Am I, which keeps the same kind of record. */
export function QuestionLog({
  p,
  entries,
}: {
  p: GameProps<unknown>;
  entries: { by: string; kind: string; text: string; reply: string | null }[];
}) {
  const { t } = useT();
  if (!entries.length) return null;
  return (
    <Panel title={t('tq.log')}>
      <ol className="grid gap-2">
        {[...entries].reverse().map((e, i) => (
          <li key={entries.length - i} className="flex items-center gap-3">
            <Avatar id={p.avatar(e.by)} size={28} label={p.name(e.by)} />
            <span dir="auto" className="min-w-0 flex-1">
              {e.kind === 'guess' && <strong>{t('tq.guessed')} </strong>}
              {e.kind === 'clue' && <strong>{t('who.clueWas')} </strong>}
              {e.kind === 'pass' ? t('who.passed') : e.text}
            </span>
            {e.reply && (
              <Badge
                tone={
                  ['yes', 'correct'].includes(e.reply) ? 'good' : ['no', 'wrong'].includes(e.reply) ? 'bad' : 'warn'
                }
              >
                {t(`reply.${e.reply}`)}
              </Badge>
            )}
          </li>
        ))}
      </ol>
    </Panel>
  );
}
