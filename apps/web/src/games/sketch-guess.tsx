import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Eraser, Trash2, Undo2 } from 'lucide-react';
import type { Stroke } from '@wanger/shared';
import { Avatar, Button, cx, IconButton } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import {
  Board,
  Gained,
  NextButton,
  Note,
  Option,
  Panel,
  Progressed,
  Secret,
  Stage,
  TextEntry,
  type GameProps,
} from './kit.tsx';

interface View {
  drawer: string;
  isDrawer: boolean;
  canGuess: boolean;
  options: string[];
  word: string | null;
  pattern: number[];
  strokes: Stroke[];
  solved: string[];
  guesses: { by: string; text: string }[];
  gained: Record<string, number>;
}
/** Index is what travels over the wire. Names are translated so colours are not the only label. */
export const INKS = [
  ['black', '#16131f'],
  ['white', '#ffffff'],
  ['red', '#e0312d'],
  ['orange', '#f7861c'],
  ['yellow', '#ffd02e'],
  ['green', '#1f9d4d'],
  ['teal', '#12b5a6'],
  ['blue', '#2467e8'],
  ['purple', '#8446d8'],
  ['pink', '#f46fae'],
  ['brown', '#8a5127'],
  ['grey', '#8c8c99'],
] as const;
const SIZES = [6, 14, 30] as const;
const W = 1000;
const H = 750;
const CHUNK = 128;
const FLUSH_MS = 80;

/** Points are 0–1000 in both directions; the canvas is 4:3. */
export function pathOf(points: number[]): string {
  let d = '';
  for (let i = 0; i + 1 < points.length; i += 2) d += `${i ? 'L' : 'M'}${points[i]} ${(points[i + 1]! * H) / 1000}`;
  // A single tap should leave a dot.
  return points.length === 2 ? `${d}h0.1` : d;
}
const Line = ({ s }: { s: Stroke }) => (
  <path
    d={pathOf(s.points)}
    stroke={INKS[s.color]?.[1]}
    strokeWidth={s.size}
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

export default function SketchGuess(p: GameProps<View>) {
  const { t, n } = useT();
  const { v, game } = p;
  const drawing = game.phase === 'drawing';
  if (game.phase === 'picking')
    return (
      <Board>
        <Stage tone="bg-plum border-plum-deep">
          <Avatar id={p.avatar(v.drawer)} size={80} />
          <h2 className="text-3xl">
            {v.isDrawer ? t('sketch.pick') : t('sketch.picking', { name: p.name(v.drawer) })}
          </h2>
        </Stage>
        {v.isDrawer && (
          <div className="grid gap-3 sm:grid-cols-3">
            {v.options.map((o, i) => (
              <Option key={o} disabled={p.busy} onClick={() => void p.act({ type: 'pick', index: i })}>
                {o}
              </Option>
            ))}
          </div>
        )}
      </Board>
    );
  return (
    <Board>
      <div className="text-center" role="status">
        {v.isDrawer && drawing && p.shared ? (
          <Secret label={t('sketch.showWord')}>
            <p dir="auto" className="font-display text-4xl">
              {v.word}
            </p>
          </Secret>
        ) : v.word ? (
          <p>
            {t(v.isDrawer && drawing ? 'sketch.draw' : 'sketch.itWas')}{' '}
            <strong dir="auto" className="font-display text-4xl font-normal" data-testid="word">
              {v.word}
            </strong>
          </p>
        ) : (
          <p className="text-xl">
            {t('sketch.isDrawing', { name: p.name(v.drawer) })}{' '}
            <span
              className="inline-flex gap-3 align-middle"
              aria-label={t('sketch.letters', { lengths: v.pattern.map((x) => n(x)).join(' + ') })}
            >
              {v.pattern.map((len, i) => (
                <span key={i} className="inline-flex gap-1" aria-hidden>
                  {Array.from({ length: len }, (_, j) => (
                    <span key={j} className="h-1 w-4 rounded bg-ink" />
                  ))}
                </span>
              ))}
            </span>
          </p>
        )}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_18rem]">
        {v.isDrawer && drawing ? <Easel p={p} /> : <Picture strokes={v.strokes} />}
        <div className="grid gap-4">
          {drawing && v.canGuess && (
            <TextEntry
              label={t('sketch.guess')}
              button={t('play.guess')}
              maxLength={60}
              busy={p.busy}
              onSend={(text) => p.act({ type: 'guess', text })}
            />
          )}
          {drawing && v.solved.includes(p.me) && <Note>{t('sketch.solved')}</Note>}
          <Panel title={t('sketch.guesses')}>
            <ol className="flex max-h-64 flex-col-reverse gap-1.5 overflow-auto" aria-live="polite">
              {[...v.guesses].reverse().map((g, i) => (
                <li key={v.guesses.length - i}>
                  <strong>{p.name(g.by)}</strong>: <bdi>{g.text}</bdi>
                </li>
              ))}
            </ol>
            {!v.guesses.length && <p className="text-muted">{t('sketch.noGuesses')}</p>}
          </Panel>
        </div>
      </div>
      {drawing ? (
        <Progressed
          p={p}
          done={v.solved}
          ids={game.players.filter((x) => x.active && x.id !== v.drawer).map((x) => x.id)}
        />
      ) : (
        <>
          <Gained p={p} gained={v.gained} />
          <NextButton p={p} />
        </>
      )}
    </Board>
  );
}

const Picture = ({ strokes }: { strokes: Stroke[] }) => {
  const { t } = useT();
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={t('sketch.canvas')}
      data-testid="canvas"
      className="w-full rounded-tile border-b-6 border-line bg-white"
    >
      {strokes.map((s) => (
        <Line key={s.id} s={s} />
      ))}
    </svg>
  );
};

function Easel({ p }: { p: GameProps<View> }) {
  const { t } = useT();
  const { strokes } = p.v;
  const [color, setColor] = useState(0);
  const [size, setSize] = useState<number>(SIZES[1]);
  const [live, setLive] = useState<Stroke[]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const current = useRef<{ stroke: Stroke; sent: number } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const stream = useRef(p.stream);
  stream.current = p.stream;

  const flush = () => {
    const c = current.current;
    if (!c) return;
    while (c.sent < c.stroke.points.length) {
      const points = c.stroke.points.slice(c.sent, c.sent + CHUNK);
      c.sent += points.length;
      const { id } = c.stroke;
      // If a piece is refused or lost, drop the local copy so the screen shows what others see.
      void stream
        .current({ type: 'stroke', id, color: c.stroke.color, size: c.stroke.size, points })
        .catch(() => setLive((l) => l.filter((s) => s.id !== id)));
    }
  };
  useEffect(() => () => clearInterval(timer.current), []);
  // The server's copy replaces the local one as soon as it has every point.
  const confirmed = new Map(strokes.map((s) => [s.id, s.points.length]));
  const local = live.filter((s) => (confirmed.get(s.id) ?? 0) < s.points.length);
  const localIds = new Set(local.map((s) => s.id));

  const at = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    const clamp = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 1000);
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)] as const;
  };
  const show = (stroke: Stroke) =>
    setLive((l) => [...l.filter((s) => s.id !== stroke.id).slice(-20), { ...stroke, points: [...stroke.points] }]);
  const down = (e: PointerEvent) => {
    if (e.button !== 0 || current.current) return;
    e.preventDefault();
    svg.current!.setPointerCapture(e.pointerId);
    const stroke: Stroke = {
      id: crypto.getRandomValues(new Uint32Array(2)).join('').slice(0, 24),
      color,
      size,
      points: [...at(e)],
    };
    current.current = { stroke, sent: 0 };
    show(stroke);
    timer.current = setInterval(flush, FLUSH_MS);
  };
  const move = (e: PointerEvent) => {
    const c = current.current;
    if (!c) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const x of events.length ? events : [e]) {
      const [px, py] = at(x);
      const q = c.stroke.points;
      // Skip points that would not be visible.
      if (Math.hypot(px - q.at(-2)!, py - q.at(-1)!) >= 4) q.push(px, py);
    }
    show(c.stroke);
  };
  const up = () => {
    if (!current.current) return;
    clearInterval(timer.current);
    flush();
    current.current = null;
  };
  return (
    <div className="grid gap-3">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t('sketch.yourCanvas')}
        data-testid="canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="w-full cursor-crosshair touch-none rounded-tile border-b-6 border-line bg-white"
      >
        {strokes
          .filter((s) => !localIds.has(s.id))
          .map((s) => (
            <Line key={s.id} s={s} />
          ))}
        {local.map((s) => (
          <Line key={s.id} s={s} />
        ))}
      </svg>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div role="group" aria-label={t('sketch.colours')} className="flex flex-wrap justify-center gap-1.5">
          {INKS.map(([name, hex], i) => (
            <button
              key={name}
              type="button"
              aria-label={t(`ink.${name}`)}
              aria-pressed={color === i}
              onClick={() => setColor(i)}
              style={{ background: hex }}
              className={cx(
                'size-11 rounded-xl border-2',
                color === i ? 'scale-110 border-ink ring-3 ring-marigold' : 'border-line',
              )}
            >
              {name === 'white' && <Eraser className="mx-auto size-5 text-night" aria-hidden />}
            </button>
          ))}
        </div>
        <div role="group" aria-label={t('sketch.size')} className="flex gap-1">
          {SIZES.map((s, i) => (
            <button
              key={s}
              type="button"
              aria-label={t(`sketch.size${i}`)}
              aria-pressed={size === s}
              onClick={() => setSize(s)}
              className={cx(
                'grid size-11 place-items-center rounded-xl border-2',
                size === s ? 'border-ink' : 'border-transparent',
              )}
            >
              <span className="rounded-full bg-ink" style={{ width: 6 + s * 0.7, height: 6 + s * 0.7 }} />
            </button>
          ))}
        </div>
        <IconButton label={t('sketch.undo')} disabled={!strokes.length} onClick={() => void p.act({ type: 'undo' })}>
          <Undo2 />
        </IconButton>
        <Button variant="quiet" size="sm" disabled={!strokes.length} onClick={() => void p.act({ type: 'clear' })}>
          <Trash2 className="size-5" aria-hidden />
          {t('sketch.clear')}
        </Button>
      </div>
    </div>
  );
}
