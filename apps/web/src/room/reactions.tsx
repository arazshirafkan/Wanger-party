import { useEffect, useRef, useState } from 'react';
import { REACTIONS, type Reaction } from '@wanger/shared';
import { useT } from '../lib/i18n.ts';
import type { RoomConnection } from '../lib/room.ts';
import type { RoomProps } from './commands.ts';

const LIFE_MS = 2600;
/** Something to do with your hands while waiting. A fixed set, so nothing needs moderating. */
export function ReactionBar({ run }: { run: RoomProps['commands']['run'] }) {
  const { t } = useT();
  return (
    <div role="group" aria-label={t('reaction.label')} className="flex flex-wrap gap-1">
      {(Object.keys(REACTIONS) as Reaction[]).map((id) => (
        <button
          key={id}
          type="button"
          aria-label={t(`reaction.${id}`)}
          onClick={() => void run({ type: 'react', reaction: id })}
          className="grid size-12 place-items-center rounded-full text-2xl transition hover:bg-sunken active:scale-125"
        >
          <span aria-hidden>{REACTIONS[id]}</span>
        </button>
      ))}
    </div>
  );
}
/** Draws everyone's reactions rising over the page. */
export function ReactionLayer({ conn, name }: { conn: RoomConnection; name: (seat: string) => string }) {
  const [items, setItems] = useState<{ id: number; seat: string; reaction: Reaction; x: number }[]>([]);
  const next = useRef(0);
  useEffect(
    () =>
      conn.onReaction((seat, reaction) => {
        const id = next.current++;
        setItems((l) => [...l.slice(-24), { id, seat, reaction, x: 8 + Math.random() * 78 }]);
        setTimeout(() => setItems((l) => l.filter((i) => i.id !== id)), LIFE_MS);
      }),
    [conn],
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-30 overflow-hidden" data-testid="reactions">
      {items.map((i) => (
        <span
          key={i.id}
          style={{ left: `${i.x}%` }}
          className="absolute bottom-16 grid animate-float justify-items-center"
        >
          <span className="text-5xl">{REACTIONS[i.reaction]}</span>
          <span className="rounded-lg bg-ink px-2 text-sm font-semibold text-bg">{name(i.seat)}</span>
        </span>
      ))}
    </div>
  );
}
