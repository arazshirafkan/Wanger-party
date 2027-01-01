import { useEffect, useId, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx.ts';

export const Card = ({ className, ...rest }: HTMLAttributes<HTMLDivElement>) => (
  <div {...rest} className={cx('rounded-tile border-b-4 border-edge bg-surface p-5', className)} />
);

type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info';
const TONE: Record<Tone, string> = {
  neutral: 'bg-sunken text-ink',
  good: 'bg-pool text-night',
  warn: 'bg-marigold text-night',
  bad: 'bg-persimmon text-night',
  info: 'bg-sky text-night',
};
export const Badge = ({ tone = 'neutral', className, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) => (
  <span
    {...rest}
    className={cx(
      'inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-sm font-semibold whitespace-nowrap [&_svg]:size-4',
      TONE[tone],
      className,
    )}
  />
);

export const Spinner = ({ label }: { label: string }) => (
  <div role="status" className="grid place-items-center py-16">
    <div className="flex gap-2" aria-hidden>
      {['bg-persimmon', 'bg-marigold', 'bg-pool'].map((c, i) => (
        <span
          key={c}
          className={cx('size-4 animate-bounce rounded-md', c)}
          style={{ animationDelay: `${i * 120}ms` }}
        />
      ))}
    </div>
    <span className="sr-only">{label}</span>
  </div>
);

export const EmptyState = ({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) => (
  <div className="grid justify-items-start gap-3 rounded-tile border-2 border-dashed border-line p-6">
    <h2 className="text-2xl">{title}</h2>
    {children && <div className="max-w-prose text-muted">{children}</div>}
    {action}
  </div>
);

export const Progress = ({ value, max, label }: { value: number; max: number; label: string }) => (
  <div
    role="progressbar"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={max}
    aria-valuenow={value}
    className="h-3 w-full overflow-hidden rounded-full bg-sunken"
  >
    <div
      className="h-full rounded-full bg-pool transition-[width]"
      style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }}
    />
  </div>
);

/** Seconds left, recomputed from a deadline so a slept tab never drifts. */
export function useCountdown(deadline: number | null, offset = 0): number | null {
  const left = () => (deadline === null ? null : Math.max(0, Math.ceil((deadline - Date.now() - offset) / 1000)));
  const [value, setValue] = useState(left);
  useEffect(() => {
    const update = () => setValue(left());
    update();
    if (deadline === null) return;
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `left` only depends on these two
  }, [deadline, offset]);
  return value;
}
export function Timer({
  seconds,
  display,
  label,
  announce,
}: {
  seconds: number;
  display: string;
  label: string;
  /** Read out once when ten seconds remain; announcing every second would be unusable. */
  announce: string;
}) {
  const low = seconds <= 10;
  return (
    <div
      role="timer"
      aria-label={label}
      className={cx(
        'grid h-12 min-w-16 place-items-center rounded-xl border-b-4 px-3 font-display text-2xl tabular-nums transition-colors',
        low ? 'border-persimmon-deep bg-persimmon text-night' : 'border-marigold-deep bg-marigold text-night',
      )}
    >
      <span className="pt-1 leading-none">{display}</span>
      <span className="sr-only" aria-live="assertive">
        {low && seconds > 0 ? announce : ''}
      </span>
    </div>
  );
}

export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  children,
}: {
  label: string;
  tabs: readonly (readonly [T, ReactNode])[];
  value: T;
  onChange: (v: T) => void;
  children: ReactNode;
}) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex(([v]) => v === value);
    const rtl = getComputedStyle(list.current!).direction === 'rtl';
    const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, Home: -i, End: tabs.length - 1 - i }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (i + step + tabs.length) % tabs.length;
    onChange(tabs[next]![0]);
    (list.current!.children[next] as HTMLElement).focus();
  };
  return (
    <div>
      <div ref={list} role="tablist" aria-label={label} onKeyDown={onKey} className="mb-4 flex flex-wrap gap-2">
        {tabs.map(([v, text]) => (
          <button
            key={v}
            id={`${id}-${v}`}
            type="button"
            role="tab"
            aria-selected={v === value}
            aria-controls={`${id}-panel`}
            tabIndex={v === value ? 0 : -1}
            onClick={() => onChange(v)}
            className={cx(
              'inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-semibold transition',
              v === value ? 'bg-ink text-bg' : 'hover:bg-sunken',
            )}
          >
            {text}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${value}`}>
        {children}
      </div>
    </div>
  );
}

/** A short burst of game pieces. Decorative, and absent when motion is reduced. */
export function Confetti() {
  const colors = ['bg-persimmon', 'bg-marigold', 'bg-pool', 'bg-plum', 'bg-sky'];
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden motion-reduce:hidden [[data-motion=reduced]_&]:hidden"
    >
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={i}
          className={cx('absolute top-0 size-3 animate-drop rounded-sm opacity-90', colors[i % 5])}
          style={{ insetInlineStart: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 110}ms` }}
        />
      ))}
    </div>
  );
}
