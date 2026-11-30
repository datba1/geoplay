/**
 * Hand-drawn line glyphs on a 100×100 grid (content roughly 26–74).
 * Drawn with `stroke="currentColor"`; the caller decides whether they are
 * embossed into metal or inked onto paper.
 */
import type { ReactNode } from 'react';

const star = (cx: number, cy: number, r: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
};

const wing = 'M48 60 C40 48 31 43 24 43 M48 63 C40 55 31 52 26 54 M48 66 C42 63 35 63 30 66';
const plane = (
  <>
    <path d="M50 26 C53 26 54 30 54 34 V48 L72 58 V62 L54 57 V66 L60 71 V74 L50 71 L40 74 V71 L46 66 V57 L28 62 V58 L46 48 V34 C46 30 47 26 50 26 Z" />
  </>
);
const compass = (
  <>
    <circle cx="50" cy="50" r="20" />
    <path d="M50 32 L55 50 L50 68 L45 50 Z" />
    <path d="M50 32 L55 50 H45 Z" className="fill" />
    <path d="M50 26 V30 M50 70 V74 M26 50 H30 M70 50 H74" />
  </>
);

export const GLYPHS: Record<string, ReactNode> = {
  /* badges */
  departure: plane,
  explorer: compass,
  'stamps-10': (
    <>
      <rect x="28" y="36" width="44" height="30" rx="3" />
      <path d="M28 38 L50 54 L72 38" />
      <rect x="58" y="42" width="9" height="10" className="fill" />
    </>
  ),
  'stamps-30': (
    <>
      <path d="M28 34 L41 29 L59 35 L72 30 V66 L59 71 L41 65 L28 70 Z" />
      <path d="M41 29 V65 M59 35 V71" />
      <path d="M46 48 C50 44 54 52 58 47" strokeDasharray="2 3" />
    </>
  ),
  'stamps-75': (
    <>
      <circle cx="50" cy="48" r="19" />
      <path d="M31 48 H69 M50 29 C42 38 42 58 50 67 M50 29 C58 38 58 58 50 67" />
      <path d="M40 74 H60 M50 67 V74" />
    </>
  ),
  'level-5': (
    <>
      <path d={wing} />
      <path d={wing} transform="translate(100 0) scale(-1 1)" />
      <circle cx="50" cy="56" r="5" className="fill" />
    </>
  ),
  'level-10': (
    <>
      <path d="M50 24 L55 45 L76 50 L55 55 L50 76 L45 55 L24 50 L45 45 Z" />
      <path d="M50 24 L55 45 L50 50 Z M76 50 L55 55 L50 50 Z M50 76 L45 55 L50 50 Z M24 50 L45 45 L50 50 Z" className="fill" />
    </>
  ),
  'daily-1': (
    <>
      <rect x="31" y="34" width="38" height="36" rx="4" />
      <path d="M31 44 H69 M41 29 V38 M59 29 V38" />
      <path d="M41 57 L47 63 L60 50" />
    </>
  ),
  'streak-3': (
    <path d="M50 26 C58 36 66 43 66 56 C66 66 59 73 50 73 C41 73 34 66 34 57 C34 49 39 45 42 38 C45 44 47 47 50 49 C51 41 48 33 50 26 Z M50 73 C45 73 43 68 43 64 C43 59 47 57 50 53 C53 57 57 60 57 65 C57 69 54 73 50 73" />
  ),
  'streak-7': (
    <>
      <circle cx="60" cy="40" r="9" className="fill" />
      <path d="M53 47 L28 72 M52 39 L32 57 M61 49 L45 67" />
    </>
  ),
  'ts-3star': (
    <>
      <path d={star(50, 38, 12)} className="fill" />
      <path d={star(33, 62, 9)} />
      <path d={star(67, 62, 9)} />
    </>
  ),
  'ff-perfect': (
    <>
      <path d="M24 50 C34 36 66 36 76 50 C66 64 34 64 24 50 Z" />
      <circle cx="50" cy="50" r="9" />
      <circle cx="50" cy="50" r="3.5" className="fill" />
    </>
  ),
  'bs-80': (
    <>
      <path d="M33 68 L36 58 L60 34 L67 41 L43 65 Z" />
      <path d="M56 38 L63 45 M36 58 L43 65" />
      <path d="M30 74 C40 70 52 76 70 70" />
    </>
  ),

  'combo-8': <path d="M56 24 L34 54 H48 L42 76 L66 44 H52 Z" />,
  'hard-3star': (
    <>
      <path d="M28 64 L24 36 L38 48 L50 30 L62 48 L76 36 L72 64 Z" />
      <path d="M28 72 H72" />
      <circle cx="50" cy="52" r="4" className="fill" />
    </>
  ),


  /* round 4: badge families */
  'b-globe': (
    <>
      <circle cx="50" cy="50" r="22" />
      <path d="M28 50 H72 M50 28 C40 36 40 64 50 72 C60 64 60 36 50 28" />
      <path d="M31 39 H69 M31 61 H69" strokeDasharray="2 4" />
    </>
  ),
  'b-book': (
    <>
      <path d="M50 36 C42 31 33 31 26 34 V68 C33 65 42 65 50 70 C58 65 67 65 74 68 V34 C67 31 58 31 50 36 Z" />
      <path d="M50 36 V70 M32 42 H44 M32 50 H44 M56 42 H68 M56 50 H68" />
    </>
  ),
  'b-ticket': (
    <>
      <path d="M26 38 H74 V46 C70 46 68 48 68 50 C68 52 70 54 74 54 V62 H26 V54 C30 54 32 52 32 50 C32 48 30 46 26 46 Z" />
      <path d="M58 38 V62" strokeDasharray="2 4" />
      <path d="M36 50 H50" />
    </>
  ),
  'b-clock': (
    <>
      <circle cx="50" cy="52" r="20" />
      <path d="M50 40 V52 L59 58 M42 28 H58 M50 28 V32" />
    </>
  ),
  'b-speech': (
    <>
      <path d="M28 32 H72 Q76 32 76 36 V56 Q76 60 72 60 H46 L36 70 V60 H28 Q24 60 24 56 V36 Q24 32 28 32 Z" />
      <path d="M36 44 H64 M36 51 H56" />
    </>
  ),
  'b-suitcase': (
    <>
      <rect x="28" y="38" width="44" height="32" rx="4" />
      <path d="M42 38 V32 H58 V38 M28 52 H72 M38 38 V70 M62 38 V70" />
    </>
  ),
  'b-friends': (
    <>
      <circle cx="40" cy="40" r="7" />
      <circle cx="62" cy="42" r="6" />
      <path d="M26 70 C26 58 32 52 40 52 C48 52 54 58 54 70 M54 58 C56 54 59 52 62 52 C68 52 72 57 72 66" />
    </>
  ),
  'b-key': (
    <>
      <circle cx="38" cy="50" r="10" />
      <path d="M48 50 H74 M66 50 V58 M72 50 V56" />
      <circle cx="38" cy="50" r="3" className="fill" />
    </>
  ),
  'b-at': (
    <>
      <circle cx="50" cy="50" r="8" />
      <path d="M58 44 V54 C58 60 68 60 70 52 C73 38 62 28 50 28 C38 28 28 38 28 50 C28 62 38 72 50 72 C56 72 61 70 64 67" />
    </>
  ),
  'b-chest': (
    <>
      <path d="M28 46 H72 V70 H28 Z M28 46 C28 36 36 32 50 32 C64 32 72 36 72 46" />
      <path d="M28 56 H72" />
      <rect x="45" y="51" width="10" height="10" rx="1.5" className="fill" />
    </>
  ),
  'b-star': <path d={star(50, 50, 22)} />,
  'b-map': (
    <>
      <path d="M26 34 L40 28 L60 34 L74 28 V66 L60 72 L40 66 L26 72 Z" />
      <path d="M40 28 V66 M60 34 V72" />
      <path d="M46 46 L52 52 M52 46 L46 52" />
    </>
  ),
  'b-sun': (
    <>
      <path d="M30 62 A20 20 0 0 1 70 62 Z" />
      <path d="M50 30 V36 M30 40 L34 44 M70 40 L66 44 M24 62 H76 M30 70 H70" />
    </>
  ),

  /* round 4: limited event items */
  'ev-snowflake': (
    <>
      <path d="M50 26 V74 M29 38 L71 62 M29 62 L71 38" />
      <path d="M44 30 L50 36 L56 30 M44 70 L50 64 L56 70 M28 45 L36 44 L33 37 M72 55 L64 56 L67 63 M28 55 L36 56 L33 63 M72 45 L64 44 L67 37" />
    </>
  ),
  'ev-mitten': (
    <>
      <path d="M40 70 V48 C40 36 44 28 52 28 C60 28 64 36 64 46 V70 Z" />
      <path d="M40 54 C34 52 30 46 32 42 C34 38 40 40 42 44" />
      <path d="M38 62 H66 M38 66 H66" />
    </>
  ),
  'ev-snowglobe': (
    <>
      <circle cx="50" cy="44" r="18" />
      <path d="M34 66 H66 L62 74 H38 Z M38 58 H62" />
      <path d="M44 52 L50 40 L56 52 Z" className="fill" />
      <path d="M40 38 h1 M58 34 h1 M60 46 h1 M42 46 h1" />
    </>
  ),
  'ev-sleigh': (
    <>
      <path d="M28 52 H62 C66 52 68 48 68 44 V36 H72 V44 C72 52 66 58 60 58 H32 Z" />
      <path d="M26 66 H70 C74 66 76 64 76 60 M36 58 V66 M58 58 V66" />
      <path d="M36 52 V44 H48" />
    </>
  ),
  'ev-envelope': (
    <>
      <rect x="34" y="26" width="32" height="48" rx="3" />
      <path d="M34 34 L50 44 L66 34" />
      <circle cx="50" cy="56" r="6" />
      <path d="M47 56 H53 M50 53 V59" />
    </>
  ),
  'ev-blossom': (
    <>
      <path d="M30 74 C38 62 44 50 60 36 M44 54 C50 54 54 56 58 60" />
      <circle cx="62" cy="34" r="6" />
      <circle cx="46" cy="50" r="5" />
      <circle cx="60" cy="60" r="5" />
      <circle cx="62" cy="34" r="1.5" className="fill" />
    </>
  ),
  'ev-banhchung': (
    <>
      <rect x="30" y="34" width="40" height="34" rx="2" />
      <path d="M30 46 H70 M30 56 H70 M44 34 V68 M56 34 V68" />
      <path d="M44 30 L50 34 L56 30" />
    </>
  ),
  'ev-dragon': (
    <>
      <path d="M26 58 C32 46 40 44 46 50 C52 56 58 56 62 48 C66 40 72 38 76 42" />
      <path d="M70 38 L74 32 M76 42 L80 38" />
      <path d="M26 58 C24 64 28 70 34 66" />
      <circle cx="72" cy="42" r="1.6" className="fill" />
      <path d="M36 48 L38 42 M46 50 L48 44 M56 52 L58 46" />
    </>
  ),

  /* items */
  coral: (
    <path d="M50 74 V52 M50 62 L40 52 V40 M50 54 L60 44 V32 M40 52 L32 46 V40 M60 44 L68 40 M40 44 L46 38 M60 38 L54 32 M36 74 H64" />
  ),
  plane: (
    <>
      <path d="M26 50 L74 30 L60 72 L50 56 Z" />
      <path d="M74 30 L50 56 L48 68" />
    </>
  ),
  compass,
  lotus: (
    <>
      <path d="M50 66 C42 58 42 44 50 32 C58 44 58 58 50 66 Z" />
      <path d="M50 66 C40 66 31 58 28 46 C38 47 45 54 50 66 Z" />
      <path d="M50 66 C60 66 69 58 72 46 C62 47 55 54 50 66 Z" />
      <path d="M32 72 H68" />
    </>
  ),
  lantern: (
    <>
      <path d="M38 40 C44 34 56 34 62 40 C66 46 66 56 62 62 C56 68 44 68 38 62 C34 56 34 46 38 40 Z" />
      <path d="M44 34 V29 H56 V34 M44 67 V71 H56 V67 M50 35 V67 M41 38 C38 46 38 56 41 64 M59 38 C62 46 62 56 59 64" />
      <path d="M50 71 V77" />
    </>
  ),
  kite: (
    <>
      <path d="M50 26 L66 44 L50 62 L34 44 Z" />
      <path d="M50 26 V62 M34 44 H66" />
      <path d="M50 62 C46 66 54 69 50 73 C46 76 52 78 50 78" />
    </>
  ),
  balloon: (
    <>
      <path d="M50 26 C63 26 68 37 66 46 C64 55 56 60 50 62 C44 60 36 55 34 46 C32 37 37 26 50 26 Z" />
      <path d="M44 60 L46 67 M56 60 L54 67 M50 26 V62" />
      <rect x="44" y="67" width="12" height="8" rx="1.5" />
    </>
  ),
  telescope: (
    <>
      <path d="M28 54 L62 36 L67 45 L33 63 Z" />
      <path d="M62 36 L66 34 L71 43 L67 45 M48 52 L40 74 M48 52 L57 74 M48 52 V74" />
    </>
  ),
  ship: (
    <>
      <path d="M26 60 H74 L67 70 H33 Z" />
      <path d="M50 60 V26" />
      <path d="M50 29 L66 55 H50 M50 33 L36 55 H50" />
      <path d="M50 26 L58 29 L50 32" className="fill" />
    </>
  ),
  volcano: (
    <>
      <path d="M26 72 L42 46 H58 L74 72 Z" />
      <path d="M42 46 L46 52 L50 48 L54 53 L58 46" />
      <path d="M48 42 C44 37 48 33 46 28 M54 41 C58 36 55 32 58 27" />
    </>
  ),
  aurora: (
    <>
      <path d="M26 42 C34 32 42 48 50 38 C58 28 66 44 74 34" />
      <path d="M26 52 C34 42 42 58 50 48 C58 38 66 54 74 44" strokeDasharray="3 3" />
      <path d="M26 72 L38 60 L46 67 L56 56 L74 72 Z" />
    </>
  ),
  satellite: (
    <>
      <rect x="43" y="43" width="14" height="14" rx="2" transform="rotate(45 50 50)" />
      <rect x="22" y="46" width="15" height="8" transform="rotate(45 50 50)" />
      <rect x="63" y="46" width="15" height="8" transform="rotate(45 50 50)" />
      <path d="M40 40 L33 33 M30 30 C34 26 38 30 34 34" />
    </>
  ),
};

/** Renders a glyph; `.fill` sub-shapes are filled with the stroke colour. */
export function Glyph({ id, width = 6 }: { id: string; width?: number }) {
  return (
    <g fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" className="glyph">
      {GLYPHS[id] ?? GLYPHS.compass}
    </g>
  );
}
