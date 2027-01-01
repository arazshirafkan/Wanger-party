import { useCallback, useMemo, useState } from 'react';
import type { RoomCommand, RoomSnapshot } from '@wanger/shared';
import { useToast } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import type { RoomConnection } from '../lib/room.ts';

/** Sends room commands and shows refusals. `busy` names the command in flight. */
export function useRoomCommands(conn: RoomConnection) {
  const toast = useToast();
  const { error } = useT();
  const [busy, setBusy] = useState<RoomCommand['type'] | null>(null);
  const run = useCallback(
    async (cmd: RoomCommand): Promise<boolean> => {
      setBusy(cmd.type);
      try {
        await conn.cmd(cmd);
        return true;
      } catch (e) {
        toast(error(e), 'bad');
        return false;
      } finally {
        setBusy(null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `error` changes identity on every render
    [conn, toast],
  );
  return useMemo(() => ({ run, busy }), [run, busy]);
}
export interface RoomProps {
  room: RoomSnapshot;
  isHost: boolean;
  commands: ReturnType<typeof useRoomCommands>;
  offset: number;
}
export const TEAM_TILE = [
  'bg-persimmon border-persimmon-deep',
  'bg-sky border-sky-deep',
  'bg-marigold border-marigold-deep',
  'bg-pool border-pool-deep',
];
