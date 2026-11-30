/**
 * Seasonal events. Each comes back every year between the same dates (UTC+7, like the daily reset).
 * While an event is live, every finished game earns event tokens; the event's own games open
 * one per week and give more. Tokens buy limited items that only exist during the event.
 */

export type EventId = 'winter' | 'lunar';

export interface EventItem {
  id: string;
  cost: number;
  name: { en: string; vi: string };
}

export interface EventDef {
  id: EventId;
  name: { en: string; vi: string };
  tagline: { en: string; vi: string };
  /** Month (1–12) and day of the first and last day. The end may fall in the next year. */
  start: [number, number];
  end: [number, number];
  accent: string;
  /** Event games and the day (counted from the first day) each one opens. */
  games: { slug: string; opensOn: number }[];
  /** Community goal: plays of the event games by everyone. */
  goal: number;
  items: EventItem[];
}

export const EVENTS: EventDef[] = [
  {
    id: 'winter',
    name: { en: 'Christmas and New Year', vi: 'Giáng sinh và Năm mới' },
    tagline: {
      en: 'Long nights in the north, midnight racing around the globe, frost on every flag.',
      vi: 'Đêm dài ở phương bắc, nửa đêm chạy vòng quanh địa cầu, sương giá phủ từng lá cờ.',
    },
    start: [12, 15],
    end: [1, 5],
    accent: '#7cc4ff',
    games: [
      { slug: 'winter-night', opensOn: 0 },
      { slug: 'winter-midnight', opensOn: 7 },
      { slug: 'winter-frost', opensOn: 14 },
    ],
    goal: 2000,
    items: [
      { id: 'snowflake', cost: 30, name: { en: 'Snowflake pin', vi: 'Ghim bông tuyết' } },
      { id: 'mitten', cost: 60, name: { en: 'Knitted mitten', vi: 'Găng tay len' } },
      { id: 'snowglobe', cost: 100, name: { en: 'Snow globe', vi: 'Quả cầu tuyết' } },
      { id: 'sleigh', cost: 160, name: { en: 'Polar sleigh', vi: 'Xe trượt tuyết' } },
    ],
  },
  {
    id: 'lunar',
    name: { en: 'Lunar New Year', vi: 'Tết Nguyên Đán' },
    tagline: {
      en: 'Lanterns over the capitals, red envelopes full of numbers, the first sunrise of spring.',
      vi: 'Đèn lồng trên các thủ đô, phong bao lì xì đầy con số, bình minh đầu tiên của mùa xuân.',
    },
    start: [1, 30],
    end: [2, 20],
    accent: '#f25f5c',
    games: [
      { slug: 'lunar-lantern', opensOn: 0 },
      { slug: 'lunar-envelope', opensOn: 7 },
      { slug: 'lunar-sunrise', opensOn: 14 },
    ],
    goal: 2000,
    items: [
      { id: 'envelope', cost: 30, name: { en: 'Red envelope', vi: 'Bao lì xì' } },
      { id: 'blossom', cost: 60, name: { en: 'Peach blossom', vi: 'Cành đào' } },
      { id: 'banhchung', cost: 100, name: { en: 'Square rice cake', vi: 'Bánh chưng' } },
      { id: 'dragon', cost: 160, name: { en: 'Dragon lantern', vi: 'Đèn rồng' } },
    ],
  },
];

export const EVENT_SLUGS = EVENTS.flatMap((e) => e.games.map((g) => g.slug));
export const isEventGame = (slug: string) => EVENT_SLUGS.includes(slug);
export const eventOfGame = (slug: string) => EVENTS.find((e) => e.games.some((g) => g.slug === slug)) ?? null;

/** Today as YYYY-MM-DD in UTC+7 (same as the daily challenge). */
export const todayKey = (now = Date.now()) => new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);

const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const addDays = (key: string, n: number) => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string) =>
  Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86_400_000);

export interface EventWindow {
  def: EventDef;
  /** e.g. "winter-2026": progress (tokens, items) is kept per year. */
  key: string;
  start: string;
  end: string;
  status: 'live' | 'upcoming';
  /** Days until it starts (upcoming) or until it ends (live). */
  days: number;
}

/** The live occurrence of an event, or the next one. */
export function eventWindow(def: EventDef, today = todayKey()): EventWindow {
  const year = Number(today.slice(0, 4));
  const wraps = def.end[0] < def.start[0];
  // Candidate occurrences that started last year, this year and next year.
  for (const y of [year - 1, year, year + 1]) {
    const start = ymd(y, ...def.start);
    const end = ymd(wraps ? y + 1 : y, ...def.end);
    if (today <= end) {
      const live = today >= start;
      return { def, key: `${def.id}-${y}`, start, end, status: live ? 'live' : 'upcoming', days: live ? daysBetween(today, end) : daysBetween(today, start) };
    }
  }
  throw new Error('unreachable');
}

export const liveEvent = (today = todayKey()) =>
  EVENTS.map((e) => eventWindow(e, today)).find((w) => w.status === 'live') ?? null;

/** When an event game opens (YYYY-MM-DD) in a given occurrence. */
export const gameOpensOn = (w: EventWindow, slug: string) => addDays(w.start, w.def.games.find((g) => g.slug === slug)?.opensOn ?? 0);

/** Tokens for one finished game while an event is live. */
export const tokensFor = (slug: string, stars: number) => (isEventGame(slug) ? (2 + stars) * 2 + 5 : 2 + stars);

/** Preview mode lets anyone try the event games outside the event (no tokens, no online scores). */
const PREVIEW_KEY = 'geoplay.eventPreview';
export const previewOn = () => {
  try {
    return typeof window !== 'undefined' && localStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
};
export const setPreview = (on: boolean) => {
  try {
    if (on) localStorage.setItem(PREVIEW_KEY, '1');
    else localStorage.removeItem(PREVIEW_KEY);
  } catch {}
};
