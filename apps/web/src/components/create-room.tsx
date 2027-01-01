import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import type { AudienceAge } from '@wanger/shared';
import { Button, Dialog } from '@wanger/ui';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { useMe, useSend } from '../lib/queries.ts';
import { GuestFields, useGuest } from './guest.tsx';

/** Creates a room. A visitor without an identity picks a name first, in the same step. */
export function CreateRoomButton({
  gameId,
  label,
  size,
  variant,
  before,
  audienceAge,
}: {
  gameId?: string;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'night';
  /** Stored for the room page, e.g. a party plan to start with. */
  before?: () => void;
  audienceAge?: AudienceAge;
}) {
  const { t, locale } = useT();
  const { me } = useMe();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const guest = useGuest();
  const create = useSend(
    () =>
      api<{ code: string }>('POST', '/api/rooms', {
        locale,
        ...(gameId && { gameId }),
        ...(audienceAge && { audienceAge }),
      }),
    {
      refresh: ['/api/rooms'],
      onSuccess: ({ code }) => {
        before?.();
        void navigate(`/room/${code}`);
      },
    },
  );
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await guest.enter()) create.mutate();
  };
  return (
    <>
      <Button
        size={size}
        variant={variant}
        loading={create.isPending}
        onClick={() => (me ? create.mutate() : setOpen(true))}
      >
        {label ?? t('room.create')}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('guest.title')} closeLabel={t('ui.close')}>
        <form onSubmit={(e) => void submit(e)} className="grid gap-4 text-ink" noValidate>
          <GuestFields guest={guest} />
          <Button type="submit" loading={guest.busy || create.isPending}>
            {t('room.create')}
          </Button>
        </form>
      </Dialog>
    </>
  );
}
