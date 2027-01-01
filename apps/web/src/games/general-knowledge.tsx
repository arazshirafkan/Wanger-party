import { useT } from '../lib/i18n.ts';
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
  question: { text: string; category: string; difficulty: number };
  typed: boolean;
  options: string[];
  mine: string | null;
  answered: string[];
  reveal: {
    answer: string;
    explanation: string;
    answers: Record<string, { text: string; correct: boolean }>;
    gained: Record<string, number>;
  } | null;
}
export default function GeneralKnowledge(p: GameProps<View>) {
  const { t, topic } = useT();
  const { v } = p;
  const send = (text: string) => p.act({ type: 'answer', text });
  const r = v.reveal;
  return (
    <Board>
      <Stage>
        <p className="font-semibold">
          {topic(v.question.category)} ·{' '}
          {t(`option.${['easy', 'medium', 'hard'][v.question.difficulty - 1] ?? 'medium'}`)}
        </p>
        <h2 dir="auto" className="max-w-2xl text-3xl sm:text-4xl">
          {v.question.text}
        </h2>
      </Stage>
      {v.typed ? (
        !r &&
        (v.mine === null ? (
          <Panel>
            <TextEntry
              label={t('play.yourAnswer')}
              button={t('play.send')}
              maxLength={120}
              onSend={send}
              busy={p.busy}
            />
          </Panel>
        ) : (
          <Note>{t('play.youAnswered', { answer: v.mine })}</Note>
        ))
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {v.options.map((o) => (
            <Option
              key={o}
              selected={v.mine === o}
              disabled={v.mine !== null || Boolean(r) || p.busy}
              onClick={() => void send(o)}
              mark={r ? (o === r.answer ? 'right' : o === v.mine ? 'wrong' : undefined) : undefined}
            >
              {o}
            </Option>
          ))}
        </div>
      )}
      {r ? (
        <Panel title={t('gk.answer', { answer: r.answer })}>
          {r.explanation && <p dir="auto">{r.explanation}</p>}
          {v.typed && (
            <ul className="grid gap-1">
              {Object.entries(r.answers).map(([id, a]) => (
                <li key={id}>
                  {a.correct ? '✓' : '✕'} <span className="sr-only">{t(a.correct ? 'play.right' : 'play.wrong')}</span>
                  <strong>{p.name(id)}</strong>: <bdi>{a.text}</bdi>
                </li>
              ))}
            </ul>
          )}
          <Gained p={p} gained={r.gained} />
          <NextButton p={p} />
        </Panel>
      ) : (
        <Progressed p={p} done={v.answered} />
      )}
    </Board>
  );
}
