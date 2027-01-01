import { Avatar, cx } from '@wanger/ui';
import { useT } from '../lib/i18n.ts';
import { Board, Note, type GameProps } from './kit.tsx';

interface View {
  size: number;
  current: string;
  lines: (string | null)[];
  boxes: (string | null)[];
  last: number | null;
  scores: Record<string, number>;
}
const LINE = ['bg-persimmon', 'bg-sky-deep', 'bg-pool-deep', 'bg-marigold-deep'];
const BOX = ['bg-persimmon', 'bg-sky', 'bg-pool', 'bg-marigold'];

export default function DotsAndBoxes(p: GameProps<View>) {
  const { t, n } = useT();
  const { v, game } = p;
  const size = v.size;
  const seat = (id: string) => game.players.findIndex((x) => x.id === id) % 4;
  const playing = game.phase === 'turn' && p.myTurn && !p.screen;
  const line = (index: number, row: number, col: number, across: boolean) => {
    const owner = v.lines[index]!;
    return (
      <button
        key={`l${index}`}
        type="button"
        data-line={index}
        disabled={!playing || owner !== null || p.busy}
        onClick={() => void p.act({ type: 'line', line: index })}
        aria-label={
          t(across ? 'boxes.across' : 'boxes.down', { row: n(row + 1), col: n(col + 1) }) +
          (owner ? ` · ${p.name(owner)}` : '')
        }
        style={{ gridRow: across ? row * 2 + 1 : row * 2 + 2, gridColumn: across ? col * 2 + 2 : col * 2 + 1 }}
        className={cx(
          // The line is thin, but the area that reacts to a finger is not.
          "relative rounded-full transition before:absolute before:content-['']",
          across ? 'before:-inset-y-3.5 before:inset-x-0.5' : 'before:-inset-x-3.5 before:inset-y-0.5',
          owner ? LINE[seat(owner)] : 'bg-line enabled:hover:bg-ink',
          index === v.last && 'outline-3 outline-offset-1 outline-ink',
        )}
      />
    );
  };
  return (
    <Board>
      <div className="flex min-h-12 items-center justify-center gap-3 text-xl font-semibold" role="status">
        {game.phase === 'turn' && (
          <>
            <Avatar id={p.avatar(v.current)} size={40} />
            {v.current === p.me ? t('play.yourTurn') : t('play.turnOf', { name: p.name(v.current) })}
          </>
        )}
      </div>
      <ul className="flex flex-wrap justify-center gap-2">
        {game.players.map((x) => (
          <li
            key={x.id}
            className={cx(
              'flex items-center gap-2 rounded-xl py-1 ps-1 pe-3 font-semibold text-night',
              BOX[seat(x.id)],
              x.id === v.current && game.phase === 'turn' ? 'outline-3 outline-offset-2 outline-ink' : 'opacity-80',
            )}
          >
            <Avatar id={p.avatar(x.id)} size={32} />
            {p.name(x.id)}
            <span className="font-display text-xl">{n(v.scores[x.id] ?? 0)}</span>
          </li>
        ))}
      </ul>
      {/* A board has no reading direction: it looks the same to everyone at the table. */}
      <div
        dir="ltr"
        role="group"
        aria-label={t('boxes.board')}
        className="mx-auto grid aspect-square w-full max-w-[min(36rem,62svh)] rounded-tile border-b-4 border-edge bg-surface p-4 sm:p-6"
        style={{
          gridTemplateColumns: `repeat(${size}, 14px minmax(0, 1fr)) 14px`,
          gridTemplateRows: `repeat(${size}, 14px minmax(0, 1fr)) 14px`,
        }}
      >
        {v.boxes.map((owner, i) => {
          const row = Math.floor(i / size);
          const col = i % size;
          return (
            <div
              key={`b${i}`}
              style={{ gridRow: row * 2 + 2, gridColumn: col * 2 + 2 }}
              className={cx('grid place-items-center rounded-lg', owner && `animate-pop ${BOX[seat(owner)]}`)}
            >
              {owner && <Avatar id={p.avatar(owner)} size={34} label={p.name(owner)} />}
            </div>
          );
        })}
        {Array.from({ length: (size + 1) * (size + 1) }, (_, i) => (
          <span
            key={`d${i}`}
            aria-hidden
            className="size-3.5 rounded-full bg-ink"
            style={{ gridRow: Math.floor(i / (size + 1)) * 2 + 1, gridColumn: (i % (size + 1)) * 2 + 1 }}
          />
        ))}
        {Array.from({ length: (size + 1) * size }, (_, i) => line(i, Math.floor(i / size), i % size, true))}
        {Array.from({ length: (size + 1) * size }, (_, i) =>
          line((size + 1) * size + i, Math.floor(i / (size + 1)), i % (size + 1), false),
        )}
      </div>
      {game.phase === 'turn' && <Note>{t('boxes.hint')}</Note>}
    </Board>
  );
}
