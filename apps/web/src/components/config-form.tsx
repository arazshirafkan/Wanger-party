import { useState } from 'react';
import { X } from 'lucide-react';
import type { ConfigField, ConfigFields } from '@wanger/game-engine';
import { Button, Choices, IconButton, MultiChoices, Stepper, Switch, TextField } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';

/** Most specific translation first: game + field, then field. Shared with the i18n test. */
export const fieldKeys = (gameId: string, key: string) => [`field.${gameId}.${key}`, `field.${key}`];
export const optionKeys = (gameId: string, key: string, option: string) => [
  `option.${gameId}.${key}.${option}`,
  `option.${key}.${option}`,
  `option.${option}`,
];
type Value = Record<string, unknown>;

/** Renders any game's settings from its declarative field list. */
export function ConfigForm({
  gameId,
  fields,
  value,
  onChange,
  disabled,
}: {
  gameId: string;
  fields: ConfigFields;
  value: Value;
  onChange: (v: Value) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-4">
      {Object.entries(fields).map(([key, field]) => (
        <Field
          key={key}
          gameId={gameId}
          name={key}
          field={field}
          value={value[key] ?? field.default}
          onChange={(v) => onChange({ ...value, [key]: v })}
          disabled={disabled}
        />
      ))}
    </div>
  );
}
function Field({
  gameId,
  name,
  field,
  value,
  onChange,
  disabled,
}: {
  gameId: string;
  name: string;
  field: ConfigField;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
}) {
  const { t, n } = useT();
  const label = t(fieldKeys(gameId, name));
  const option = (o: string) => (/^\d+$/.test(o) ? n(Number(o)) : t(optionKeys(gameId, name, o)));
  switch (field.kind) {
    case 'bool':
      return <Switch label={label} checked={value as boolean} onChange={onChange} disabled={disabled} />;
    case 'int':
      return (
        <Stepper
          label={label}
          value={value as number}
          display={n(value as number)}
          min={field.min}
          max={field.max}
          step={field.step}
          onChange={onChange}
          labels={{ less: t('ui.less'), more: t('ui.more') }}
          disabled={disabled}
        />
      );
    case 'choice':
      return (
        <Choices
          label={label}
          value={value as string}
          onChange={onChange}
          options={field.options.map((o) => [o, option(o)])}
          disabled={disabled}
        />
      );
    case 'multi':
      return (
        <MultiChoices
          label={label}
          value={value as string[]}
          onChange={onChange}
          min={field.min}
          max={field.max}
          options={field.options.map((o) => [o, option(o)])}
          disabled={disabled}
        />
      );
    case 'texts':
      return <Texts label={label} field={field} value={value as string[]} onChange={onChange} disabled={disabled} />;
  }
}
function Texts({
  label,
  field,
  value,
  onChange,
  disabled,
}: {
  label: string;
  field: Extract<ConfigField, { kind: 'texts' }>;
  value: string[];
  onChange: (v: string[]) => void;
  disabled?: boolean;
}) {
  const { t } = useT();
  const [draft, setDraft] = useState('');
  return (
    <div className="grid gap-2">
      {!disabled && value.length < field.max && (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            onChange([...value, draft.trim()]);
            setDraft('');
          }}
        >
          <div className="flex-1">
            <TextField
              label={label}
              maxLength={field.maxLength}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </div>
          <Button type="submit" variant="secondary">
            {t('ui.add')}
          </Button>
        </form>
      )}
      {value.length > 0 && (
        <ul className="grid gap-1" aria-label={label}>
          {value.map((v) => (
            <li key={v} className="flex items-center gap-2 rounded-xl bg-sunken ps-3">
              <span dir="auto" className="flex-1">
                {v}
              </span>
              {!disabled && (
                <IconButton
                  label={t('ui.removeItem', { name: v })}
                  onClick={() => onChange(value.filter((x) => x !== v))}
                >
                  <X />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
