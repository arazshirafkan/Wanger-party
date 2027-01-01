import type { ReactNode } from 'react';
import { cx } from './cx.ts';

/** Sixteen original faces built from a few shapes on a 64×64 board. */
const N = '#10222b';
const W = '#ffffff';
const eyes = (x = 10, y = 34, r = 3.2) => (
  <g fill={N}>
    <circle cx={32 - x} cy={y} r={r} />
    <circle cx={32 + x} cy={y} r={r} />
  </g>
);
const wide = (x = 9, y = 30) => (
  <>
    <circle cx={32 - x} cy={y} r="8" fill={W} />
    <circle cx={32 + x} cy={y} r="8" fill={W} />
    {eyes(x, y, 4)}
  </>
);
const pointy = (c: string, inner: string) => (
  <>
    <path d="M12 30 14 8l17 12zM52 30 50 8 33 20z" fill={c} />
    <path d="m17 21 1-7 7 5zM47 21l-1-7-7 5z" fill={inner} />
  </>
);
const round = (c: string, inner: string, y = 18, r = 9) => (
  <>
    <circle cx="15" cy={y} r={r} fill={c} />
    <circle cx="49" cy={y} r={r} fill={c} />
    <circle cx="15" cy={y} r={r / 2} fill={inner} />
    <circle cx="49" cy={y} r={r / 2} fill={inner} />
  </>
);
const head = (c: string, ry = 20) => <ellipse cx="32" cy="36" rx="22" ry={ry} fill={c} />;
const smile = (y = 44) => (
  <path d={`M26 ${y}q6 6 12 0`} fill="none" stroke={N} strokeWidth="2.6" strokeLinecap="round" />
);
const nose = (c = N, y = 40) => <ellipse cx="32" cy={y} rx="4" ry="3" fill={c} />;

const FACES: Record<string, [string, ReactNode]> = {
  fox: [
    '#8dbbff',
    <>
      {pointy('#ff7a3c', N)}
      {head('#ff7a3c')}
      <path d="M10 38q12 0 22 12 10-12 22 0-4 18-22 18T10 38" fill={W} />
      {eyes(11)}
      {nose(N, 47)}
    </>,
  ],
  owl: [
    '#ffc53d',
    <>
      {pointy('#8a5a3c', '#8a5a3c')}
      {head('#8a5a3c', 22)}
      {wide(10, 32)}
      <path d="m32 36 5 6-5 6-5-6z" fill="#ffb020" />
    </>,
  ],
  cat: [
    '#ff9db9',
    <>
      {pointy('#51606b', '#ff9db9')}
      {head('#51606b')}
      <g fill="#d8f26e">
        <circle cx="22" cy="34" r="5" />
        <circle cx="42" cy="34" r="5" />
      </g>
      {eyes(10, 34, 2.4)}
      {nose('#ff9db9', 42)}
      {smile(46)}
    </>,
  ],
  bear: [
    '#b9dd5c',
    <>
      {round('#a86b3f', '#e3ad7f')}
      {head('#a86b3f')}
      <ellipse cx="32" cy="44" rx="10" ry="8" fill="#e3ad7f" />
      {eyes(11, 32)}
      {nose(N, 41)}
    </>,
  ],
  frog: [
    '#c6a0f0',
    <>
      <circle cx="18" cy="20" r="10" fill="#4fae54" />
      <circle cx="46" cy="20" r="10" fill="#4fae54" />
      {head('#4fae54', 18)}
      <circle cx="18" cy="20" r="6" fill={W} />
      <circle cx="46" cy="20" r="6" fill={W} />
      {eyes(14, 20, 3.4)}
      <path d="M18 40q14 12 28 0" fill="none" stroke={N} strokeWidth="2.8" strokeLinecap="round" />
    </>,
  ],
  whale: [
    '#ffc53d',
    <>
      <path d="M32 16V8m0 4q-6-8-10-2m10 2q6-8 10-2" stroke={W} strokeWidth="3" fill="none" strokeLinecap="round" />
      {head('#3f7fd0')}
      <path d="M12 44q20 10 40 0-6 12-20 12T12 44" fill={W} />
      {eyes(14, 36)}
    </>,
  ],
  bee: [
    '#8dbbff',
    <>
      <path d="M24 16 20 6m20 10 4-10" stroke={N} strokeWidth="3" strokeLinecap="round" />
      {head('#ffc53d')}
      <path d="M14 24q18-10 36 0l3 7q-21-8-42 0z" fill={N} />
      {eyes(10, 39)}
      {smile(46)}
    </>,
  ],
  panda: [
    '#55cfbd',
    <>
      {round(N, N, 18, 8)}
      {head(W)}
      <ellipse cx="21" cy="34" rx="7" ry="8" fill={N} />
      <ellipse cx="43" cy="34" rx="7" ry="8" fill={N} />
      <g fill={W}>
        <circle cx="22" cy="33" r="3" />
        <circle cx="42" cy="33" r="3" />
      </g>
      {nose(N, 43)}
      {smile(47)}
    </>,
  ],
  lion: [
    '#8dbbff',
    <>
      <circle cx="32" cy="35" r="28" fill="#c8642a" />
      {head('#ffc04d', 18)}
      {eyes(9, 34)}
      {nose(N, 41)}
      {smile(45)}
    </>,
  ],
  duck: [
    '#ff9db9',
    <>
      {head('#ffd64a', 22)}
      {eyes(11, 30)}
      <path d="M18 40q14-8 28 0-4 9-14 9t-14-9" fill="#ff7a3c" />
    </>,
  ],
  crab: [
    '#b9dd5c',
    <>
      <path d="M8 24a8 8 0 1 1 12-8l-6 2zM56 24a8 8 0 1 0-12-8l6 2z" fill="#e0452b" />
      {head('#e0452b', 16)}
      {wide(9, 28)}
      {smile(42)}
    </>,
  ],
  koala: [
    '#ff7350',
    <>
      {round('#94a7b0', '#ffc8d6', 24, 12)}
      {head('#94a7b0')}
      <ellipse cx="32" cy="39" rx="5" ry="8" fill={N} />
      {eyes(12, 33)}
    </>,
  ],
  tiger: [
    '#55cfbd',
    <>
      {round('#ff9a2e', W, 17, 7)}
      {head('#ff9a2e')}
      <path
        d="M32 16v9M25 17l2 7M39 17l-2 7M11 36h7M53 36h-7M13 43h6M51 43h-6"
        stroke={N}
        strokeWidth="3"
        strokeLinecap="round"
      />
      {eyes(9, 34)}
      {nose('#e0507a', 42)}
      {smile(45)}
    </>,
  ],
  snail: [
    '#ffc53d',
    <>
      <path d="M14 20 12 8m10 11 3-11" stroke="#8d6fc0" strokeWidth="4" strokeLinecap="round" />
      <path d="M8 54q-2-34 10-36t12 24l26 2q4 10-4 10z" fill="#8d6fc0" />
      <circle cx="42" cy="36" r="15" fill="#ff7350" />
      <path d="M42 36q0-5 5-4t3 8-11 4-5-13 12-5" fill="none" stroke={N} strokeWidth="2.6" />
      <circle cx="15" cy="28" r="2.6" fill={N} />
      <circle cx="23" cy="28" r="2.6" fill={N} />
    </>,
  ],
  robot: [
    '#ff9db9',
    <>
      <path d="M32 16V8" stroke={N} strokeWidth="3" />
      <circle cx="32" cy="7" r="4" fill="#ff7350" />
      <rect x="11" y="16" width="42" height="38" rx="9" fill="#7f97a3" />
      <rect x="17" y="24" width="30" height="14" rx="6" fill={N} />
      <g fill="#74dfcf">
        <circle cx="25" cy="31" r="3.4" />
        <circle cx="39" cy="31" r="3.4" />
      </g>
      <path d="M22 46h20" stroke={N} strokeWidth="4" strokeDasharray="4 3" />
    </>,
  ],
  ghost: [
    '#c6a0f0',
    <>
      <path d="M12 58V34a20 20 0 0 1 40 0v24l-7-6-6 6-7-6-7 6-6-6z" fill={W} />
      {eyes(8, 32, 4)}
      <ellipse cx="32" cy="42" rx="4" ry="5" fill={N} />
    </>,
  ],
};

/** Decorative by default, because the player's name is always written next to it. */
export function Avatar({
  id,
  size = 44,
  label,
  className,
}: {
  id: string;
  size?: number;
  label?: string;
  className?: string;
}) {
  const [bg, face] = FACES[id] ?? FACES.fox!;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cx('shrink-0 rounded-[30%]', className)}
    >
      <rect width="64" height="64" fill={bg} />
      {face}
    </svg>
  );
}
