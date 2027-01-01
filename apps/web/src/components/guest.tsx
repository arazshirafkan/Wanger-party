import { useState } from 'react';
import { AVATARS, displayNameSchema, type Avatar as AvatarId } from '@wanger/shared';
import { Avatar, cx, TextField } from '@wanger/ui';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { queryClient } from '../lib/queries.ts';

export function AvatarPicker({ value, onChange }: { value: AvatarId; onChange: (a: AvatarId) => void }) {
  const { t } = useT();
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{t('profile.avatar')}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-2">
        {AVATARS.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={a === value}
            aria-label={t(`avatar.${a}`)}
            onClick={() => onChange(a)}
            className={cx(
              'grid place-items-center rounded-2xl border-4 p-0.5',
              a === value ? 'border-ink' : 'border-transparent hover:border-line',
            )}
          >
            <Avatar id={a} size={44} />
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function useGuest() {
  const { locale, error, t } = useT();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>(() => AVATARS[Math.floor(Math.random() * AVATARS.length)]!);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const enter = async (): Promise<boolean> => {
    if (!displayNameSchema.safeParse(name).success) {
      setProblem(t('invalid.displayName'));
      return false;
    }
    setBusy(true);
    setProblem(null);
    try {
      await api('POST', '/api/auth/guest', { displayName: name, avatar, locale });
      await queryClient.invalidateQueries({ queryKey: ['/api/me'] });
      return true;
    } catch (e) {
      setProblem(error(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { name, setName, avatar, setAvatar, problem, busy, enter };
}
export function GuestFields({ guest }: { guest: ReturnType<typeof useGuest> }) {
  const { t } = useT();
  return (
    <>
      <p className="text-muted">{t('guest.intro')}</p>
      <TextField
        label={t('profile.name')}
        value={guest.name}
        onChange={(e) => guest.setName(e.target.value)}
        error={guest.problem}
        maxLength={24}
        autoComplete="nickname"
        hint={t('profile.nameHint')}
      />
      <AvatarPicker value={guest.avatar} onChange={guest.setAvatar} />
    </>
  );
}
