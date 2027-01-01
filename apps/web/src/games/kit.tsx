import { createContext, use, useState, type FormEvent, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { GameSnapshot, Locale } from '@wanger/shared';
import { Avatar, Button, cx, TextField } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';

export type Action = { type: string; [k: string]: unknown };
export interface GameProps<V> {
  /** What the server lets this seat see. Nothing else exists on the client. */
  v: V;
  game: GameSnapshot;
  me: string;
  isHost: boolean;
  config: Record<string, unknown>;
  /** Language of the game's content, which can differ from the interface. */
  locale: Locale;
  /** Sends an action, shows a refusal as a toast, and resolves to whether it was accepted. */
  act: (a: Action) => Promise<boolean>;
  /** Same without the toast or busy state, for high-frequency actions. */
  stream: (a: Action) => Promise<void>;
  busy: boolean;
  myTurn: boolean;
  name: (id: string) => string;
  avatar: (id: string) => string;
  teamOf: (id: string) => number | null;
  secondsLeft: number | null;
  shared: boolean;
  /** A television everyone looks at. Nothing can be tapped, and `me` is nobody. */
  screen?: boolean;
}
/** On a shared screen, anything meant for a hand disappears. */
export const ScreenContext = createContext(false);

/** The coloured tile that carries the one thing everybody should look at. */
export const Stage = ({
  tone = 'bg-sky border-sky-deep',
  children,
  className,
}: {
  tone?: string;
  children: ReactNode;
  className?: string;
}) => (
  <section
    className={cx(
      'grid justify-items-center gap-3 rounded-tile border-b-6 px-5 py-8 text-center text-night',
      tone,
      className,
    )}
  >
    {children}
  </section>
);
export const Panel = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section className="grid gap-3 rounded-tile border-b-4 border-edge bg-surface p-4 sm:p-5">
    {title && <h2 className="text-2xl">{title}</h2>}
    {children}
  </section>
);
export const Board = ({ children }: { children: ReactNode }) => <div className="grid gap-5">{children}</div>;
export const Note = ({ children }: { children: ReactNode }) => (
  <p role="status" className="text-center text-lg text-muted">
    {children}
  </p>
);

/** Big answer tile. Correctness is shown with an icon and text, not only colour. */
export function Option({
  children,
  onClick,
  disabled,
  selected,
  mark,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  selected?: boolean;
  mark?: 'right' | 'wrong';
}) {
  const { t } = useT();
  const screen = use(ScreenContext);
  return (
    <button
      type="button"
      disabled={disabled || screen}
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl border-b-6 px-4 py-3 text-lg font-semibold transition active:translate-y-0.5 active:border-b-4',
        mark === 'right'
          ? 'border-pool-deep bg-pool text-night'
          : mark === 'wrong'
            ? 'border-persimmon-deep bg-persimmon text-night'
            : selected
              ? 'border-marigold-deep bg-marigold text-night'
              : 'border-line bg-surface inset-ring-2 inset-ring-line enabled:hover:bg-sunken',
      )}
    >
      {mark && (
        <span aria-label={t(mark === 'right' ? 'play.right' : 'play.wrong')}>{mark === 'right' ? '✓' : '✕'}</span>
      )}
      {selected && !mark && <Check className="size-5" aria-hidden />}
      <span dir="auto">{children}</span>
    </button>
  );
}

/** One line of text with a button. Clears only when the server accepted it. */
export function TextEntry({
  label,
  button,
  onSend,
  maxLength,
  busy,
  disabled,
  keep,
  variant,
}: {
  label: string;
  button: string;
  onSend: (text: string) => Promise<boolean>;
  maxLength: number;
  busy?: boolean;
  disabled?: boolean;
  keep?: boolean;
  variant?: 'primary' | 'secondary';
}) {
  const [text, setText] = useState('');
  const screen = use(ScreenContext);
  if (screen) return null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (value && (await onSend(value)) && !keep) setText('');
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="flex items-end gap-2">
      <div className="flex-1">
        <TextField
          label={label}
          dir="auto"
          value={text}
          maxLength={maxLength}
          disabled={disabled}
          autoComplete="off"
          enterKeyHint="send"
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <Button type="submit" variant={variant} loading={busy} disabled={disabled || !text.trim()}>
        {button}
      </Button>
    </form>
  );
}

/** Who has acted. Shows that something happened, never what. */
export function Progressed({
  p,
  done,
  ids,
}: {
  p: GameProps<unknown>;
  done: readonly string[];
  ids?: readonly string[];
}) {
  const { t } = useT();
  const list = ids ?? p.game.players.filter((x) => x.active).map((x) => x.id);
  return (
    <ul className="flex flex-wrap justify-center gap-2" aria-label={t('play.progress')}>
      {list.map((id) => {
        const ok = done.includes(id);
        return (
          <li key={id} className="grid w-16 justify-items-center gap-1 text-center text-xs">
            <span className="relative">
              <Avatar id={p.avatar(id)} size={40} className={ok ? undefined : 'opacity-50'} />
              {ok && (
                <span className="absolute -end-1.5 -bottom-1.5 grid size-5 place-items-center rounded-full bg-pool text-night">
                  <Check className="size-4" aria-label={t('play.doneMark')} />
                </span>
              )}
            </span>
            <span className="w-full truncate">{p.name(id)}</span>
          </li>
        );
      })}
    </ul>
  );
}
/** Points from the round that just ended. */
export function Gained({ p, gained }: { p: GameProps<unknown>; gained: Record<string, number> }) {
  const { n } = useT();
  const rows = Object.entries(gained)
    .filter(([, x]) => x !== 0)
    .sort((a, b) => b[1] - a[1]);
  if (!rows.length) return null;
  return (
    <ul className="flex flex-wrap justify-center gap-2">
      {rows.map(([id, x]) => (
        <li key={id} className="flex items-center gap-2 rounded-xl bg-sunken py-1 ps-1 pe-3 font-semibold">
          <Avatar id={p.avatar(id)} size={30} />
          {p.name(id)}
          <span dir="ltr" className="font-display text-lg">
            {n(x, { signDisplay: 'always' })}
          </span>
        </li>
      ))}
    </ul>
  );
}
export function NextButton({ p, also }: { p: GameProps<unknown>; also?: boolean }) {
  const { t } = useT();
  if (p.screen) return null;
  if (!p.isHost && !also) return <Note>{t('play.nextSoon')}</Note>;
  return (
    <Button size="lg" className="justify-self-center" loading={p.busy} onClick={() => void p.act({ type: 'next' })}>
      {t('play.next')}
    </Button>
  );
}
/** Secret that stays hidden until tapped, for people sitting next to each other. */
export function Secret({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const screen = use(ScreenContext);
  if (screen) return null;
  return (
    <div className="grid justify-items-center gap-3">
      {open && <div className="animate-pop">{children}</div>}
      <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? t('play.hide') : label}
      </Button>
    </div>
  );
}
