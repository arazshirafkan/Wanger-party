import { AppError, cleanText } from '@wanger/shared';

/**
 * Declarative configuration. One description gives us the TypeScript type, the
 * server-side validation, and the generic settings form in the web app.
 */
export type ConfigField =
  | { kind: 'int'; min: number; max: number; step: number; default: number }
  | { kind: 'bool'; default: boolean }
  | { kind: 'choice'; options: readonly string[]; default: string }
  | { kind: 'multi'; options: readonly string[]; min: number; max: number; default: readonly string[] }
  | { kind: 'texts'; max: number; maxLength: number; default: readonly string[] };
export type ConfigFields = Record<string, ConfigField>;

declare const valueType: unique symbol;
type Typed<T> = ConfigField & { [valueType]?: T };
export type ConfigOf<F> = { [K in keyof F]: F[K] extends Typed<infer T> ? T : never };

export const int = (min: number, max: number, def: number, step = 1): Typed<number> => ({
  kind: 'int',
  min,
  max,
  step,
  default: def,
});
export const bool = (def: boolean): Typed<boolean> => ({ kind: 'bool', default: def });
export const choice = <const T extends string>(options: readonly T[], def: T): Typed<T> => ({
  kind: 'choice',
  options,
  default: def,
});
export const multi = <const T extends string>(
  options: readonly T[],
  def: readonly NoInfer<T>[],
  min = 1,
  max = options.length,
): Typed<T[]> => ({ kind: 'multi', options, min, max, default: def });
export const texts = (max: number, maxLength: number): Typed<string[]> => ({
  kind: 'texts',
  max,
  maxLength,
  default: [],
});

export function defaultConfig<F extends ConfigFields>(fields: F): ConfigOf<F> {
  return Object.fromEntries(
    Object.entries(fields).map(([k, f]) => [k, Array.isArray(f.default) ? [...f.default] : f.default]),
  ) as ConfigOf<F>;
}

/** Missing keys use defaults, unknown keys are dropped, invalid values are refused. */
export function parseConfig<F extends ConfigFields>(fields: F, input: Record<string, unknown>): ConfigOf<F> {
  const bad = (key: string): never => {
    throw new AppError('VALIDATION', 400, { field: key });
  };
  const out: Record<string, unknown> = defaultConfig(fields);
  for (const [key, f] of Object.entries(fields)) {
    if (!Object.hasOwn(input, key) || input[key] === undefined) continue;
    const v = input[key];
    switch (f.kind) {
      case 'int':
        if (!Number.isInteger(v) || (v as number) < f.min || (v as number) > f.max) bad(key);
        out[key] = v;
        break;
      case 'bool':
        if (typeof v !== 'boolean') bad(key);
        out[key] = v;
        break;
      case 'choice':
        if (!f.options.includes(v as string)) bad(key);
        out[key] = v;
        break;
      case 'multi': {
        if (!Array.isArray(v)) return bad(key);
        const set = [...new Set(v)];
        if (set.length < f.min || set.length > f.max || set.some((x) => !f.options.includes(x as string))) bad(key);
        out[key] = set;
        break;
      }
      case 'texts': {
        if (!Array.isArray(v) || v.length > f.max || v.some((x) => typeof x !== 'string')) return bad(key);
        const cleaned = (v as string[]).map(cleanText).filter(Boolean);
        if (cleaned.some((x) => x.length > f.maxLength)) bad(key);
        out[key] = [...new Set(cleaned)];
        break;
      }
    }
  }
  return out as ConfigOf<F>;
}
