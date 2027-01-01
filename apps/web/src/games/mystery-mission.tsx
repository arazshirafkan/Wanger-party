import { Lightbulb, MapPin } from 'lucide-react';
import { useState } from 'react';
import { Avatar, Badge, Button, cx, TextField } from '@wanger/ui';
import { foldText } from '@wanger/shared';
import { useT } from '../lib/i18n.ts';
import { Board, Note, Panel, Stage, type GameProps } from './kit.tsx';

interface View {
  title: string;
  intro: string;
  stage: {
    kind: 'code' | 'suspect' | 'place' | 'choice';
    title: string;
    intro: string;
    options: { id: string; label: string; facts: string[] }[];
    clueCount: number;
  } | null;
  myClues: { id: number; text: string; shared: boolean }[];
  board: { id: number; text: string; owner: string }[];
  votes: Record<string, string>;
  ruledOut: string[];
  digits: (string | null)[];
  mistakes: number;
  hintsLeft: number;
  lastAttempt: { answer: string; ok: boolean } | null;
}
export default function MysteryMission(p: GameProps<View>) {
  const { t, n } = useT();
  const { v } = p;
  const [code, setCode] = useState('');
  const mine = v.votes[p.me];
  const voters = (answer: string) => (
    <span className="flex flex-wrap justify-center gap-1">
      {Object.entries(v.votes)
        .filter(([, a]) => a === answer)
        .map(([id]) => (
          <Avatar key={id} id={p.avatar(id)} size={28} label={p.name(id)} />
        ))}
    </span>
  );
  if (!v.stage)
    return (
      <Board>
        <Stage tone="bg-pool border-pool-deep">
          <MapPin className="size-12" aria-hidden />
          <h2 className="text-4xl">{v.title}</h2>
          <p className="max-w-xl text-lg">{v.intro}</p>
        </Stage>
        <Panel title={t('mission.how')}>
          <p>{t('mission.howText')}</p>
        </Panel>
        {p.isHost ? (
          <Button
            size="lg"
            className="justify-self-center"
            loading={p.busy}
            onClick={() => void p.act({ type: 'begin' })}
          >
            {t('mission.begin')}
          </Button>
        ) : (
          <Note>{t('mission.waitBegin')}</Note>
        )}
      </Board>
    );
  const s = v.stage;
  const digits = foldText(code).replace(/[^1-9]/g, '');
  return (
    <Board>
      <Stage tone="bg-pool border-pool-deep">
        <p className="font-semibold">{v.title}</p>
        <h2 className="text-3xl">{s.title}</h2>
        <p className="max-w-xl text-lg">{s.intro}</p>
      </Stage>
      {v.lastAttempt && !v.lastAttempt.ok && (
        <p role="alert" className="rounded-xl border-2 border-danger p-3 text-center font-semibold text-danger">
          {t('mission.wrong', { count: v.mistakes })}
        </p>
      )}
      {s.kind !== 'choice' && (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {!p.screen && (
            <Panel title={t('mission.yourClues')}>
              {v.myClues.length ? (
                <ul className="grid gap-2">
                  {v.myClues.map((c) => (
                    <li key={c.id} className="grid gap-2 rounded-xl bg-marigold p-3 text-night">
                      <span>{c.text}</span>
                      {c.shared ? (
                        <Badge>{t('mission.shared')}</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={p.busy}
                          onClick={() => void p.act({ type: 'share', clue: c.id })}
                        >
                          {t('mission.share')}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">{t('mission.noClues')}</p>
              )}
            </Panel>
          )}
          <Panel title={t('mission.board', { shared: n(v.board.length), total: n(s.clueCount) })}>
            <ul className="grid gap-2">
              {v.board.map((c) => (
                <li key={c.id} className="flex items-start gap-2 rounded-xl bg-sunken p-3">
                  <Avatar id={p.avatar(c.owner)} size={28} label={p.name(c.owner)} />
                  {c.text}
                </li>
              ))}
            </ul>
            {!p.screen && (
              <Button
                variant="secondary"
                className="justify-self-start"
                disabled={p.busy || v.hintsLeft < 1}
                onClick={() => void p.act({ type: 'hint' })}
              >
                <Lightbulb className="size-5" aria-hidden />
                {t('mission.hint', { count: v.hintsLeft })}
              </Button>
            )}
          </Panel>
        </div>
      )}
      <Panel title={t('mission.decide')}>
        <p className="text-muted">{t('mission.majority')}</p>
        {s.kind === 'code' ? (
          <>
            <p dir="ltr" className="flex justify-center gap-2" aria-label={t('mission.known')}>
              {v.digits.map((d, i) => (
                <span
                  key={i}
                  className="grid size-14 place-items-center rounded-xl bg-night font-display text-3xl text-marigold"
                >
                  {d ?? '•'}
                </span>
              ))}
            </p>
            {!p.screen && (
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void p.act({ type: 'vote', answer: digits });
                }}
              >
                <div className="flex-1">
                  <TextField
                    label={t('mission.code')}
                    hint={t('mission.codeHint')}
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="off"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </div>
                <Button type="submit" className="mb-6" disabled={digits.length !== 4} loading={p.busy}>
                  {t('mission.vote')}
                </Button>
              </form>
            )}
            {[...new Set(Object.values(v.votes))].map((a) => (
              <p key={a} className="flex items-center gap-3">
                <bdi className="font-display text-2xl">{a}</bdi>
                {voters(a)}
              </p>
            ))}
          </>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {s.options.map((o) => {
              const out = v.ruledOut.includes(o.id);
              return (
                <button
                  key={o.id}
                  type="button"
                  disabled={p.screen || out || p.busy}
                  aria-pressed={mine === o.id}
                  onClick={() => void p.act({ type: 'vote', answer: o.id })}
                  className={cx(
                    'grid content-start gap-1 rounded-2xl border-b-4 p-4 text-start',
                    mine === o.id
                      ? 'border-marigold-deep bg-marigold text-night'
                      : 'border-line bg-bg enabled:hover:bg-sunken',
                    out && 'line-through opacity-50',
                  )}
                >
                  <span className="font-display text-xl">{o.label}</span>
                  {o.facts.map((f) => (
                    <span key={f} className="text-sm">
                      {f}
                    </span>
                  ))}
                  {out && <span className="sr-only">{t('mission.ruledOut')}</span>}
                  {voters(o.id)}
                </button>
              );
            })}
          </div>
        )}
      </Panel>
    </Board>
  );
}
