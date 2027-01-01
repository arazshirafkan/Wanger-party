import {
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { LoaderCircle, Minus, Plus } from 'lucide-react';
import { cx } from './cx.ts';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'night' | 'paper';
type Size = 'sm' | 'md' | 'lg';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-persimmon text-night border-persimmon-deep hover:brightness-105',
  secondary: 'bg-surface text-ink border-line inset-ring-2 inset-ring-line hover:bg-sunken',
  quiet: 'bg-transparent text-ink border-transparent hover:bg-sunken',
  danger: 'bg-surface text-danger border-danger inset-ring-2 inset-ring-danger hover:bg-sunken',
  // For coloured backgrounds that look the same in both themes.
  night: 'bg-night text-white border-black hover:brightness-125',
  paper: 'bg-white text-night border-black/25 hover:brightness-95',
};
const SIZE: Record<Size, string> = {
  sm: 'min-h-10 px-3.5 text-sm rounded-xl',
  md: 'min-h-12 px-5 rounded-2xl',
  lg: 'min-h-14 px-7 text-lg rounded-2xl',
};
/** Exported so links can look like buttons while staying links. */
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', className?: string): string =>
  cx(
    'inline-flex items-center justify-center gap-2 border-b-4 border-x-0 border-t-0 border-solid font-semibold select-none transition',
    'active:translate-y-0.5 active:border-b-2 disabled:opacity-50 disabled:pointer-events-none',
    VARIANT[variant],
    SIZE[size],
    className,
  );

export function Button({
  variant,
  size,
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, className)}
    >
      {loading && <LoaderCircle className="size-5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/** Icon-only button. The label is required and doubles as a tooltip. */
export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...rest}
      className={cx(
        'inline-grid size-11 shrink-0 place-items-center rounded-xl text-ink transition hover:bg-sunken disabled:opacity-40 [&_svg]:size-5',
        className,
      )}
    >
      {children}
    </button>
  );
}

const box =
  'w-full min-h-12 rounded-xl border-2 border-line bg-surface px-3.5 text-base text-ink placeholder:text-muted aria-invalid:border-danger';

interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  hideLabel?: boolean;
}
function Field({ id, label, hint, error, hideLabel, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'font-semibold'}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-note`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-note`} role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
const described = (id: string, p: FieldProps) => ({
  id,
  'aria-invalid': Boolean(p.error) || undefined,
  'aria-describedby': p.hint || p.error ? `${id}-note` : undefined,
});

export function TextField({
  label,
  hint,
  error,
  hideLabel,
  className,
  ...rest
}: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const own = useId();
  const id = rest.id ?? own;
  const f = { label, hint, error, hideLabel };
  return (
    <Field id={id} {...f}>
      <input {...rest} {...described(id, f)} className={cx(box, className)} />
    </Field>
  );
}
export function TextArea({
  label,
  hint,
  error,
  hideLabel,
  className,
  ...rest
}: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  const f = { label, hint, error, hideLabel };
  return (
    <Field id={id} {...f}>
      <textarea rows={4} {...rest} {...described(id, f)} className={cx(box, 'py-2.5', className)} />
    </Field>
  );
}
export function Select({
  label,
  hint,
  error,
  hideLabel,
  options,
  className,
  ...rest
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement> & { options: readonly (readonly [string, string])[] }) {
  const id = useId();
  const f = { label, hint, error, hideLabel };
  return (
    <Field id={id} {...f}>
      <select {...rest} {...described(id, f)} className={cx(box, className)}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Switch({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-12 items-center justify-between gap-4">
      <label htmlFor={id} className="grid">
        <span className="font-semibold">{label}</span>
        {hint && (
          <span id={`${id}-note`} className="text-sm text-muted">
            {hint}
          </span>
        )}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={hint ? `${id}-note` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'flex h-8 w-14 shrink-0 items-center rounded-full border-2 px-1 transition disabled:opacity-50',
          checked ? 'justify-end border-pool-deep bg-pool' : 'justify-start border-muted bg-sunken',
        )}
      >
        <span
          className={cx(
            'grid size-5 place-items-center rounded-full text-[11px] leading-none font-bold',
            checked ? 'bg-night text-pool' : 'bg-muted text-surface',
          )}
          aria-hidden
        >
          {checked ? '✓' : ''}
        </span>
      </button>
    </div>
  );
}

export function Checkbox({
  label,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" {...rest} className="size-5 shrink-0 accent-pool-deep" />
      <span>{label}</span>
    </label>
  );
}

/** Single choice as a row of tiles; a real radio group underneath. */
export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  hideLabel,
}: {
  label: string;
  options: readonly (readonly [T, ReactNode])[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
  hideLabel?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className={hideLabel ? 'sr-only' : 'mb-1.5 font-semibold'}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text]) => (
          <label
            key={v}
            className={cx(
              'relative grid min-h-11 place-items-center rounded-xl border-2 px-4 font-medium transition has-disabled:opacity-60',
              'has-focus-visible:outline-3 has-focus-visible:outline-link has-focus-visible:outline-offset-2',
              v === value ? 'border-ink bg-ink text-bg' : 'border-line bg-surface hover:bg-sunken',
            )}
          >
            <input
              type="radio"
              className="absolute inset-0 cursor-pointer opacity-0"
              name={name}
              checked={v === value}
              onChange={() => onChange(v)}
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function MultiChoices({
  label,
  options,
  value,
  onChange,
  min,
  max,
  disabled,
}: {
  label: string;
  options: readonly (readonly [string, string])[];
  value: readonly string[];
  onChange: (v: string[]) => void;
  min: number;
  max: number;
  disabled?: boolean;
}) {
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="mb-1.5 font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text]) => {
          const on = value.includes(v);
          const locked = on ? value.length <= min : value.length >= max;
          return (
            <button
              key={v}
              type="button"
              aria-pressed={on}
              disabled={locked}
              onClick={() => onChange(on ? value.filter((x) => x !== v) : [...value, v])}
              className={cx(
                'min-h-11 rounded-xl border-2 px-3.5 font-medium transition',
                on ? 'border-ink bg-ink text-bg' : 'border-line bg-surface hover:bg-sunken',
                disabled && 'opacity-60',
              )}
            >
              {on && <span aria-hidden>✓ </span>}
              {text}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Stepper({
  label,
  value,
  display,
  min,
  max,
  step = 1,
  onChange,
  labels,
  disabled,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  labels: { less: string; more: string };
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex min-h-12 items-center justify-between gap-4">
      <span id={id} className="font-semibold">
        {label}
      </span>
      <div className="flex items-center rounded-xl border-2 border-line bg-surface">
        <IconButton
          label={`${labels.less}: ${label}`}
          disabled={disabled || value <= min}
          onClick={() => onChange(Math.max(min, value - step))}
        >
          <Minus />
        </IconButton>
        <output className="min-w-12 text-center font-display text-xl tabular-nums" aria-live="polite">
          {display}
        </output>
        <IconButton
          label={`${labels.more}: ${label}`}
          disabled={disabled || value >= max}
          onClick={() => onChange(Math.min(max, value + step))}
        >
          <Plus />
        </IconButton>
      </div>
    </div>
  );
}
