import type { ReactNode } from 'react';
import {
  BookOpen,
  Brain,
  ChessPawn,
  Compass,
  Drama,
  Lightbulb,
  MessageCircle,
  Music,
  Pencil,
  Puzzle,
  Search,
  Spade,
  Type,
  VenetianMask,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryId } from '@wanger/shared';

const N = '#10222b';
const W = '#fff';
const P = '#ff7350';
const M = '#ffc53d';
const T = '#55cfbd';
const U = '#c6a0f0';
const S = '#8dbbff';
const R = '#ff9db9';
const L = '#b9dd5c';

export const CATEGORY_STYLE: Record<CategoryId, { icon: LucideIcon; tile: string; color: string }> = {
  'word-games': { icon: Type, tile: 'bg-marigold border-marigold-deep', color: M },
  'social-deduction': { icon: VenetianMask, tile: 'bg-plum border-plum-deep', color: U },
  'trivia-knowledge': { icon: Lightbulb, tile: 'bg-sky border-sky-deep', color: S },
  'guessing-deduction': { icon: Search, tile: 'bg-pool border-pool-deep', color: T },
  'acting-performance': { icon: Drama, tile: 'bg-persimmon border-persimmon-deep', color: P },
  'drawing-visual': { icon: Pencil, tile: 'bg-rose border-rose-deep', color: R },
  'music-audio': { icon: Music, tile: 'bg-lime border-lime-deep', color: L },
  'memory-attention': { icon: Brain, tile: 'bg-sky border-sky-deep', color: S },
  'logic-puzzles': { icon: Puzzle, tile: 'bg-pool border-pool-deep', color: T },
  'strategy-board': { icon: ChessPawn, tile: 'bg-marigold border-marigold-deep', color: M },
  'card-games': { icon: Spade, tile: 'bg-persimmon border-persimmon-deep', color: P },
  'creative-storytelling': { icon: BookOpen, tile: 'bg-plum border-plum-deep', color: U },
  'social-conversation': { icon: MessageCircle, tile: 'bg-rose border-rose-deep', color: R },
  'reaction-skill': { icon: Zap, tile: 'bg-lime border-lime-deep', color: L },
  'cooperative-missions': { icon: Compass, tile: 'bg-sky border-sky-deep', color: S },
};

/** Lettered wooden tile with a solid lower edge. */
const tile = (x: number, y: number, c: string, glyph: string, turn = 0, s = 62) => (
  <g key={`${x}${glyph}`} transform={`translate(${x} ${y}) rotate(${turn})`}>
    <rect x={-s / 2} y={-s / 2 + 7} width={s} height={s} rx="13" fill={N} opacity=".28" />
    <rect x={-s / 2} y={-s / 2} width={s} height={s} rx="13" fill={c} />
    <text y={s * 0.24} textAnchor="middle" fontSize={s * 0.7} fontFamily="Lalezar, sans-serif" fill={N}>
      {glyph}
    </text>
  </g>
);
const bubble = (x: number, y: number, w: number, h: number, c: string, left = true) => (
  <g key={`${x}-${y}`} fill={c}>
    <rect x={x} y={y} width={w} height={h} rx="22" />
    <path d={left ? `M${x + 24} ${y + h - 4}v28l26-28z` : `M${x + w - 24} ${y + h - 4}v28l-26-28z`} />
  </g>
);
const playing = (x: number, y: number, turn: number, c: string, inner: ReactNode) => (
  <g key={`${x}${turn}`} transform={`translate(${x} ${y}) rotate(${turn})`}>
    <rect x="-38" y="-46" width="76" height="104" rx="12" fill={N} opacity=".25" />
    <rect x="-38" y="-52" width="76" height="104" rx="12" fill={c} />
    {inner}
  </g>
);

const ART: Record<string, [string, ReactNode]> = {
  'name-place-animal-thing': [
    M,
    <>
      <path d="M0 200V128q80-40 160-8t160-20v100z" fill="#f2a71b" />
      {tile(66, 84, W, 'A', -9)}
      {tile(138, 112, P, 'ب', 6)}
      {tile(210, 78, T, 'C', -4)}
      {tile(272, 124, W, 'ش', 10)}
    </>,
  ],
  'word-chain': [
    S,
    <>
      <path
        d="M20 150Q90 30 160 110T300 60"
        fill="none"
        stroke={N}
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray="2 20"
      />
      {tile(48, 126, M, 'W', -8, 56)}
      {tile(122, 80, W, 'O', 7, 56)}
      {tile(194, 116, P, 'R', -5, 56)}
      {tile(268, 74, L, 'D', 8, 56)}
    </>,
  ],
  mafia: [
    '#3a2b5c',
    <>
      <circle cx="246" cy="54" r="32" fill={M} />
      <circle cx="233" cy="46" r="28" fill="#3a2b5c" />
      <path d="M0 200v-48h36v-34h42v34h26v-58h46v58h24v-30h50v30h30v-46h40v46h26v48z" fill="#22183a" />
      <g fill={M}>
        <path d="M50 130h9v11h-9zM116 108h9v11h-9zM116 130h9v11h-9zM196 136h9v11h-9zM270 122h9v11h-9z" />
      </g>
      <ellipse cx="160" cy="92" rx="58" ry="9" fill={N} />
      <path d="M128 92q0-44 32-44t32 44z" fill={N} />
      <path d="M128 84h64v8h-64z" fill={P} />
      <path d="M118 200q0-92 42-92t42 92z" fill={U} />
      <path d="M128 124q32-14 64 0-4 22-32 10-28 12-32-10" fill={N} />
      <g fill={W}>
        <circle cx="146" cy="126" r="4" />
        <circle cx="174" cy="126" r="4" />
      </g>
    </>,
  ],
  charades: [
    P,
    <>
      <path d="M0 0h62q-6 90-62 130zM320 0h-62q6 90 62 130z" fill="#b93c1c" />
      <path d="M0 168h320v32H0z" fill="#8c2a10" />
      <path d="M160 0 92 168h136z" fill={M} opacity=".5" />
      <circle cx="160" cy="66" r="19" fill={N} />
      <path
        d="M160 90v44m0-36-42-22m42 22 40 20m-40 16-26 34m26-34 28 32"
        stroke={N}
        strokeWidth="14"
        strokeLinecap="round"
        fill="none"
      />
    </>,
  ],
  'twenty-questions': [
    T,
    <>
      <circle cx="128" cy="92" r="62" fill={W} />
      <circle cx="128" cy="92" r="62" fill="none" stroke={N} strokeWidth="13" />
      <path d="m174 138 50 46" stroke={N} strokeWidth="20" strokeLinecap="round" />
      <text x="128" y="128" textAnchor="middle" fontSize="104" fontFamily="Lalezar" fill={P}>
        ?
      </text>
      {tile(260, 62, M, '20', 9, 66)}
    </>,
  ],
  'general-knowledge': [
    S,
    <>
      <circle cx="160" cy="104" r="68" fill={W} />
      <path
        d="M100 76q30 14 20 40t18 52q-46-8-46-64M176 40q36 10 48 44-28 16-40-4t-20-10zM196 120q20-8 30 4-6 30-34 44-10-24 4-48"
        fill={L}
      />
      <ellipse
        cx="160"
        cy="104"
        rx="104"
        ry="26"
        fill="none"
        stroke={N}
        strokeWidth="8"
        transform="rotate(-18 160 104)"
      />
      <circle cx="258" cy="66" r="13" fill={P} />
      <circle cx="54" cy="50" r="7" fill={M} />
      <circle cx="276" cy="160" r="9" fill={M} />
    </>,
  ],
  'guess-the-song': [
    L,
    <>
      <circle cx="116" cy="112" r="72" fill={N} />
      <circle cx="116" cy="112" r="52" fill="none" stroke="#33505e" strokeWidth="4" />
      <circle cx="116" cy="112" r="26" fill={P} />
      <circle cx="116" cy="112" r="6" fill={W} />
      <path d="M214 148V62l62-16v84" fill="none" stroke={N} strokeWidth="12" strokeLinejoin="round" />
      <ellipse cx="200" cy="150" rx="20" ry="15" fill={N} />
      <ellipse cx="262" cy="132" rx="20" ry="15" fill={N} />
    </>,
  ],
  'sketch-guess': [
    R,
    <>
      <rect
        x="52"
        y="36"
        width="176"
        height="130"
        rx="10"
        fill={N}
        opacity=".22"
        transform="rotate(-4 140 100) translate(0 8)"
      />
      <rect x="52" y="36" width="176" height="130" rx="10" fill={W} transform="rotate(-4 140 100)" />
      <path d="M84 130q16-60 44-26t36-34 40 20" fill="none" stroke={S} strokeWidth="10" strokeLinecap="round" />
      <circle cx="100" cy="72" r="13" fill={M} />
      <g transform="rotate(38 244 90)">
        <path d="M230 18h30v104h-30z" fill={M} />
        <path d="M230 18h30V4q-15-8-30 0z" fill={P} />
        <path d="m230 122 15 30 15-30z" fill="#ffe3bd" />
        <path d="m239 140 6 12 6-12z" fill={N} />
      </g>
    </>,
  ],
  'who-am-i': [
    M,
    <>
      <path d="M70 200q4-62 90-62t90 62z" fill={P} />
      <ellipse cx="160" cy="104" rx="56" ry="62" fill="#e9a878" />
      <path d="M102 92q0-66 58-66t58 66q-20-34-58-34t-58 34" fill={N} />
      <g fill={N}>
        <circle cx="140" cy="116" r="6" />
        <circle cx="180" cy="116" r="6" />
      </g>
      <path d="M146 140q14 12 28 0" fill="none" stroke={N} strokeWidth="5" strokeLinecap="round" />
      <rect x="122" y="44" width="76" height="48" rx="5" fill={W} transform="rotate(-5 160 68)" />
      <text x="160" y="85" textAnchor="middle" fontSize="48" fontFamily="Lalezar" fill={P}>
        ?
      </text>
    </>,
  ],
  'would-you-rather': [
    U,
    <>
      <path d="M160 0h160v200H124z" fill={T} />
      <path d="M166 0 130 200" stroke={W} strokeWidth="8" />
      <path d="M34 150 84 66l50 84z" fill={N} />
      <path d="m66 96 18-30 18 30-10 8-8-6-8 8z" fill={W} />
      <circle cx="244" cy="72" r="26" fill={M} />
      <path d="M176 150q17-18 34 0t34 0 34 0 34 0v50H168z" fill={N} />
      <path
        d="M234 150V88m0 4q-26-12-34 8m34-8q26-14 36 8m-36-8q-8-20-26-16"
        stroke={N}
        strokeWidth="7"
        fill="none"
        strokeLinecap="round"
      />
    </>,
  ],
  'memory-cards': [
    S,
    <>
      {playing(
        78,
        108,
        -12,
        N,
        <path d="M-22-30h44v60h-44z" fill="none" stroke={T} strokeWidth="6" strokeDasharray="8 7" />,
      )}
      {playing(160, 96, 3, W, <path d="m0-26 8 18 20 2-15 13 4 20-17-10-17 10 4-20-15-13 20-2z" fill={P} />)}
      {playing(242, 108, 14, W, <path d="m0-26 8 18 20 2-15 13 4 20-17-10-17 10 4-20-15-13 20-2z" fill={P} />)}
    </>,
  ],
  'rock-paper-scissors': [
    L,
    <>
      <path d="M30 132q-8-50 34-58 44-8 54 28 6 42-34 50-48 4-54-20" fill="#63757e" />
      <path d="m46 104 22-16 18 8" stroke={W} strokeWidth="5" fill="none" strokeLinecap="round" opacity=".6" />
      <path d="m128 52 62-8 12 96-62 8z" fill={W} />
      <path d="m142 74 40-5m-37 24 40-5m-37 24 26-3" stroke={S} strokeWidth="5" strokeLinecap="round" />
      <g fill="none" stroke={N} strokeWidth="9" strokeLinecap="round">
        <path d="m262 122-26-76m8 76 40-72" />
        <circle cx="236" cy="140" r="15" stroke={P} />
        <circle cx="272" cy="140" r="15" stroke={P} />
      </g>
    </>,
  ],
  'truth-or-lie': [
    R,
    <>
      {bubble(28, 30, 130, 62, W)}
      {bubble(164, 60, 130, 62, W, false)}
      {bubble(66, 122, 130, 50, N)}
      <path
        d="m74 62 12 12 24-26M210 92l12 12 24-26"
        stroke="#128674"
        strokeWidth="10"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="m120 136 22 22m0-22-22 22" stroke={P} strokeWidth="10" strokeLinecap="round" />
    </>,
  ],
  'five-second-challenge': [
    P,
    <>
      <rect x="146" y="14" width="28" height="22" rx="5" fill={N} />
      <path d="m222 44 18 18" stroke={N} strokeWidth="14" strokeLinecap="round" />
      <circle cx="160" cy="112" r="76" fill={N} />
      <circle cx="160" cy="112" r="62" fill={W} />
      <path d="M160 112V50a62 62 0 0 1 59 43z" fill={M} />
      <text x="160" y="142" textAnchor="middle" fontSize="86" fontFamily="Lalezar" fill={N}>
        5
      </text>
      <path d="M30 80h36M20 112h40M30 144h36" stroke={W} strokeWidth="9" strokeLinecap="round" />
    </>,
  ],
  'mystery-mission': [
    '#1f5f73',
    <>
      <path d="M0 158q40-18 80 0t80 0 80 0 80 0v42H0z" fill={T} />
      <path d="M176 62 320 14v84z" fill={M} opacity=".75" />
      <path d="M176 62 0 26v60z" fill={M} opacity=".4" />
      <path d="m140 162 12-84h34l12 84z" fill={W} />
      <path d="m147 112 3-20h38l3 20zM141 154l3-20h50l3 20z" fill={P} />
      <rect x="150" y="48" width="38" height="30" fill={M} />
      <path d="m144 48 25-22 25 22z" fill={N} />
      <path d="M104 166q20-28 44-16 20-12 42 2 24-6 38 14z" fill={N} />
    </>,
  ],
  'code-breaking': [
    T,
    <>
      <path d="M0 140h320v60H0z" fill="#2b8f82" />
      <path d="M118 84V58a42 42 0 0 1 84 0v26" fill="none" stroke={N} strokeWidth="17" />
      <rect x="62" y="80" width="196" height="98" rx="24" fill={N} />
      {[
        [96, M, '3'],
        [139, W, '۱'],
        [182, P, '6'],
      ].map(([x, c, g]) => tile(Number(x), 120, String(c), String(g), 0, 36))}
      <rect
        x="207"
        y="102"
        width="36"
        height="36"
        rx="10"
        fill="none"
        stroke={W}
        strokeWidth="4"
        strokeDasharray="7 6"
      />
      <g strokeWidth="4" stroke={W}>
        <circle cx="130" cy="158" r="6" fill={W} />
        <circle cx="150" cy="158" r="6" fill={W} />
        <circle cx="170" cy="158" r="6" fill="none" />
        <circle cx="190" cy="158" r="2" fill={W} stroke="none" />
      </g>
    </>,
  ],
  'dots-and-boxes': [
    M,
    <>
      <path d="M88 28h48v48H88zM136 76h48v48h-48z" fill={P} />
      <path d="M184 28h48v48h-48zM88 124h48v48H88z" fill={S} />
      <path
        d="M88 28h48v48H88zM136 76h48v48h-48zM184 28h48v48h-48zM88 124h48v48H88zM184 172h48M232 76v48"
        fill="none"
        stroke={N}
        strokeWidth="7"
        strokeLinecap="round"
      />
      {[88, 136, 184, 232].flatMap((x) =>
        [28, 76, 124, 172].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="9" fill={N} />),
      )}
      <path d="m268 92-26 44 30-8 14 26z" fill={W} stroke={N} strokeWidth="6" strokeLinejoin="round" />
    </>,
  ],
  'haft-khabis': [
    P,
    <>
      <circle cx="160" cy="210" r="130" fill="#c64a2b" />
      {playing(84, 118, -22, W, <path d="M0-26 20 0 0 26-20 0z" fill={P} />)}
      {playing(
        238,
        118,
        22,
        W,
        <path d="M0 24C-24 4-26-6-22-16-16-28-4-24 0-14 4-24 16-28 22-16 26-6 24 4 0 24z" fill={P} />,
      )}
      {playing(
        160,
        98,
        0,
        M,
        <>
          <text y="26" textAnchor="middle" fontSize="82" fontFamily="Lalezar, sans-serif" fill={N}>
            7
          </text>
          <path d="M-30-50-44-80l26 18zM30-50l14-30-26 18z" fill={N} />
        </>,
      )}
    </>,
  ],
  'chain-story': [
    U,
    <>
      <path d="M0 200v-38q80-34 160 0 80-34 160 0v38z" fill="#9a6fd0" />
      <path d="M160 66q-46-32-112-16v106q66-16 112 16z" fill={W} />
      <path d="M160 66q46-32 112-16v106q-66-16-112 16z" fill="#f2ecfb" />
      <path d="M160 66v106" stroke={N} strokeWidth="6" strokeLinecap="round" />
      <g fill="none" strokeWidth="7" strokeLinecap="round">
        <path d="M68 76q36-6 70 8" stroke={P} />
        <path d="M68 100q36-6 70 8" stroke={T} />
        <path d="M68 124q30-5 44 1" stroke={S} />
        <path d="M252 76q-36-6-70 8" stroke={M} />
        <path d="M252 100q-20-4-40 0" stroke={R} />
      </g>
      <path d="M198 132q20-62 78-104-8 62-58 92z" fill={L} />
      <path d="m196 140 54-76" stroke={N} strokeWidth="5" strokeLinecap="round" />
    </>,
  ],
};

/** Illustrations are drawn from scratch for this project. */
export function GameCover({ id, className }: { id: string; className?: string }) {
  const [bg, art] = ART[id] ?? [T, null];
  return (
    <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden className={className}>
      <rect width="320" height="200" fill={bg} />
      {art}
    </svg>
  );
}
export const COVER_IDS = Object.keys(ART);
