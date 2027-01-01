import { useState } from 'react';
import { Flag } from 'lucide-react';
import type { RoomSeat } from '@wanger/shared';
import { Avatar, Button, Dialog, Select, TextArea } from '@wanger/ui';
import { api } from '../lib/api.ts';
import { useT } from '../lib/i18n.ts';
import { useSend } from '../lib/queries.ts';
import type { RoomProps } from './commands.ts';

export function ReportDialog({ roomCode, seat, onClose }: { roomCode: string; seat: RoomSeat; onClose: () => void }) {
  const { t } = useT();
  const [reason, setReason] = useState('harassment');
  const [details, setDetails] = useState('');
  const send = useSend(() => api('POST', '/api/reports', { roomCode, seatId: seat.id, reason, details }), {
    done: t('report.sent'),
    onSuccess: onClose,
  });
  return (
    <Dialog open onClose={onClose} title={t('report.name', { name: seat.name })} closeLabel={t('ui.close')}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate();
        }}
      >
        <Select
          label={t('report.reason')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          options={(['harassment', 'inappropriate-text', 'cheating', 'child-safety', 'spam', 'other'] as const).map(
            (r) => [r, t(`report.${r}`)],
          )}
        />
        <TextArea
          label={t('report.details')}
          maxLength={1000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
        <Button type="submit" loading={send.isPending}>
          {t('report.send')}
        </Button>
      </form>
    </Dialog>
  );
}

/** For during and after a game, where there is no list of players with menus. */
export function ReportButton({ room }: { room: RoomProps['room'] }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [seat, setSeat] = useState<RoomSeat | null>(null);
  const others = room.seats.filter((s) => !room.mySeats.includes(s.id));
  if (!others.length) return null;
  return (
    <>
      <Button variant="quiet" size="sm" onClick={() => setOpen(true)}>
        <Flag className="size-5" aria-hidden />
        {t('report.title')}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('report.who')} closeLabel={t('ui.close')}>
        <ul className="grid gap-1">
          {others.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-start font-semibold hover:bg-sunken"
                onClick={() => {
                  setOpen(false);
                  setSeat(s);
                }}
              >
                <Avatar id={s.avatar} size={40} />
                {s.name}
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
      {seat && <ReportDialog roomCode={room.code} seat={seat} onClose={() => setSeat(null)} />}
    </>
  );
}
