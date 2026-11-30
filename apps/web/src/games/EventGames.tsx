'use client';

/**
 * The six seasonal event games. Winter: Longest Night, Midnight Race, Frosted Flags.
 * Lunar New Year: Lantern Capitals, Red Envelopes, First Sunrise.
 * All but Frosted Flags share one multiple-choice round engine.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useI18n, type Lang } from '@/lib/i18n';
import { addGameText } from '@/lib/gameText';
import { countryName, flagUrl } from '@/lib/geo';
import { CAPITALS, capitalName, type Capital } from '@/lib/capitals';
import { CONTINENTS } from '@/lib/continents';
import { cachedApi, cacheKeys } from '@/lib/api';
import { TTL, useCached } from '@/lib/cache';
import { mulberry32, shuffle } from '@/lib/rng';
import { GameShell, type GameContext } from '@/components/GameShell';
import { CITIES, local } from './MeetingClock';

addGameText({
  en: {
    'ev.rules.common': '10 rounds, 100 points each. Every finished game during the event also earns event tokens.',
    'wn.rules.1': 'Two capitals. Pick the one with the longer night on 21 December, the winter solstice in the north.',
    'wn.rules.2': 'The further from the equator, the bigger the difference: south of the equator it is summer, with short nights.',
    'wm.rules.1': 'Pick the city that reaches midnight on 1 January first. Cities further east of London get there earlier.',
    'wm.rules.2': 'Some places are 30 or 45 minutes off the hour, and the southern hemisphere is on summer time.',
    'wf.rules.1': 'The frost melts over 12 seconds. Pick the country as early as you can: points fall as the flag clears.',
    'wf.rules.2': 'A wrong answer scores nothing for that flag.',
    'll.rules.1': 'A lantern shows a capital city. Pick the country it belongs to.',
    'le.rules.1': 'Each round asks for the bigger population or the bigger economy (GDP). Open the envelope that wins.',
    'ls.rules.1': 'Pick the city where the sun rises first (in world time) on the morning of Lunar New Year.',
    'ls.rules.2': 'East comes first, but winter days are short in the north: a southern city can beat a northern one at the same longitude.',
    'wn.q': 'Which city has the longer night on 21 December?', 'wn.night': '{h} h of darkness',
    'wm.q': 'Which city welcomes the New Year first?', 'wm.at': 'Midnight at {t} UTC',
    'wf.q': 'Which flag is under the frost?', 'wf.pts': '{n} points',
    'll.q': 'Where does this lantern belong?',
    'le.q.population': 'Which envelope holds more people?', 'le.q.gdp': 'Which envelope holds the bigger economy?',
    'ls.q': 'Who sees the first sunrise of the year?', 'ls.at': 'Sunrise {t} UTC',
    'ev.round': 'Round', 'ev.right': 'Right!', 'ev.wrong': 'Not quite.',
  },
  vi: {
    'ev.rules.common': '10 lượt, mỗi lượt 100 điểm. Mỗi lượt chơi trong thời gian sự kiện còn nhận xu sự kiện.',
    'wn.rules.1': 'Hai thủ đô. Chọn nơi có đêm dài hơn vào ngày 21 tháng 12, đông chí ở bán cầu bắc.',
    'wn.rules.2': 'Càng xa xích đạo, chênh lệch càng lớn: phía nam xích đạo đang là mùa hè, đêm ngắn.',
    'wm.rules.1': 'Chọn thành phố đến nửa đêm ngày 1 tháng 1 sớm nhất. Càng về phía đông của Luân Đôn càng đến sớm.',
    'wm.rules.2': 'Có nơi lệch 30 hoặc 45 phút, và bán cầu nam đang dùng giờ mùa hè.',
    'wf.rules.1': 'Lớp sương tan trong 12 giây. Chọn quốc gia càng sớm càng tốt: điểm giảm dần khi lá cờ rõ ra.',
    'wf.rules.2': 'Trả lời sai thì lá cờ đó không có điểm.',
    'll.rules.1': 'Đèn lồng ghi tên một thủ đô. Chọn quốc gia của thủ đô ấy.',
    'le.rules.1': 'Mỗi lượt hỏi nước đông dân hơn hoặc nền kinh tế (GDP) lớn hơn. Mở bao lì xì thắng.',
    'ls.rules.1': 'Chọn thành phố thấy mặt trời mọc sớm nhất (theo giờ quốc tế) vào sáng Tết Nguyên Đán.',
    'ls.rules.2': 'Phía đông thường đến trước, nhưng mùa đông ngày ở phương bắc ngắn: thành phố phía nam có thể thắng thành phố phía bắc cùng kinh độ.',
    'wn.q': 'Thành phố nào có đêm dài hơn vào ngày 21 tháng 12?', 'wn.night': '{h} giờ tối',
    'wm.q': 'Thành phố nào đón năm mới trước?', 'wm.at': 'Nửa đêm lúc {t} UTC',
    'wf.q': 'Lá cờ nào dưới lớp sương?', 'wf.pts': '{n} điểm',
    'll.q': 'Đèn lồng này thuộc về đâu?',
    'le.q.population': 'Bao nào chứa nhiều người hơn?', 'le.q.gdp': 'Bao nào chứa nền kinh tế lớn hơn?',
    'ls.q': 'Ai thấy bình minh đầu tiên của năm?', 'ls.at': 'Mặt trời mọc {t} UTC',
    'ev.round': 'Lượt', 'ev.right': 'Đúng rồi!', 'ev.wrong': 'Chưa đúng.',
  },
});

const ROUNDS = 10;
const continentOf = (a2: string) => CONTINENTS.find((c) => c.codes.includes(a2))?.id;
const rad = Math.PI / 180;
/** Hours of daylight at a latitude for a solar declination. */
const dayLength = (lat: number, decl: number) => {
  const x = -Math.tan(lat * rad) * Math.tan(decl * rad);
  return x >= 1 ? 0 : x <= -1 ? 24 : (24 / Math.PI) * Math.acos(x);
};
const hhmm = (h: number) => {
  const m = Math.round((((h % 24) + 24) % 24) * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/* ------------------------------------------------------------------ */
/* Shared multiple-choice engine                                       */
/* ------------------------------------------------------------------ */

interface Choice { key: string; a2?: string; label: ReactNode; reveal?: ReactNode }
interface QRound { prompt: string; head?: ReactNode; choices: Choice[]; answer: string; stamp?: string }

function ChoiceGame({ ctx, build, cls }: { ctx: GameContext; build: (rand: () => number, lang: Lang) => QRound[] | null; cls: string }) {
  const { t, lang } = useI18n();
  const rounds = useMemo(() => build(mulberry32(ctx.seed), lang), [ctx.seed, ctx.difficulty, lang, build]); // eslint-disable-line react-hooks/exhaustive-deps
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [stamps, setStamps] = useState<string[]>([]);
  if (!rounds) return <div className="card muted">{t('common.loading')}</div>;
  const r = rounds[idx];

  const choose = (key: string) => {
    if (picked) return;
    setPicked(key);
    const ok = key === r.answer;
    ctx.hit(ok);
    if (ok) {
      setScore((s) => s + 100);
      if (r.stamp) setStamps((s) => [...s, r.stamp!]);
    }
  };
  const next = () => {
    if (idx + 1 >= rounds.length) {
      const right = score / 100;
      ctx.finish({ points: score, stamps, meta: { right } }, { score: String(score), subtitle: `${right} / ${rounds.length}` });
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
  };

  return (
    <div className="game-layout" style={{ gridTemplateColumns: 'minmax(0,1fr) 240px' }}>
      <div className={`card ev-card ${cls}`}>
        <h2 className="ev-q">{r.prompt}</h2>
        {r.head}
        <div className="ev-choices" style={{ gridTemplateColumns: `repeat(${r.choices.length === 3 ? 3 : 2}, minmax(0, 1fr))` }}>
          {r.choices.map((c) => (
            <button key={c.key} className={`option ev-opt ${picked ? (c.key === r.answer ? 'right' : c.key === picked ? 'wrong' : 'dim') : ''}`} disabled={!!picked} onClick={() => choose(c.key)}>
              {c.a2 && <img src={flagUrl(c.a2)} alt="" width={40} />}
              {c.label}
              {picked && c.reveal && <span className="muted small">{c.reveal}</span>}
            </button>
          ))}
        </div>
        {picked && (
          <div className="row" style={{ justifyContent: 'center', marginTop: 14, gap: 12 }}>
            <b className={picked === r.answer ? 'pill-good' : 'pill-bad'}>{picked === r.answer ? t('ev.right') : t('ev.wrong')}</b>
            <button className="btn btn-primary btn-sm" onClick={next}>{t('common.next')} →</button>
          </div>
        )}
      </div>
      <aside className="side">
        <div className="row">
          <div className="stat-box" style={{ flex: 1 }}><small>{t('ev.round')}</small><b>{idx + 1} / {rounds.length}</b></div>
          <div className="stat-box" style={{ flex: 1 }}><small>{t('common.score')}</small><b>{score}</b></div>
        </div>
      </aside>
    </div>
  );
}

/** Picks rounds of `count` items whose values differ pairwise by at least `gap`. */
function pickSpread<T>(pool: T[], count: number, value: (x: T) => number, gap: number, rand: () => number, rounds = ROUNDS) {
  const out: T[][] = [];
  let guard = 0;
  while (out.length < rounds && guard++ < 6000) {
    const set = shuffle(pool, rand).slice(0, count);
    const vals = set.map(value).sort((a, b) => a - b);
    if (vals.slice(1).every((v, i) => v - vals[i] >= gap)) out.push(set);
  }
  return out;
}

const capLabel = (c: Capital, lang: Lang) => (
  <span className="ev-city"><b>{capitalName(c, lang)}</b><small className="muted">{countryName(c.a2, lang)}</small></span>
);

/* ------------------------------------------------------------------ */
/* Winter                                                              */
/* ------------------------------------------------------------------ */

function LongestNight({ ctx }: { ctx: GameContext }) {
  const { t } = useI18n();
  const gap = ctx.pick(2.5, 1, 0.35);
  const build = useMemo(() => (rand: () => number, lang: Lang): QRound[] => {
    const night = (c: Capital) => 24 - dayLength(c.lat, -23.44);
    const pool = CAPITALS.filter((c) => ctx.difficulty !== 'easy' || c.tier === 1);
    return pickSpread(pool, 2, night, gap, rand).map((pair) => {
      const answer = pair.reduce((a, b) => (night(a) > night(b) ? a : b));
      return {
        prompt: t('wn.q'),
        answer: answer.a2,
        stamp: answer.a2,
        choices: pair.map((c) => ({ key: c.a2, a2: c.a2, label: capLabel(c, lang), reveal: t('wn.night', { h: night(c).toFixed(1) }) })),
      };
    });
  }, [ctx.difficulty, gap, t]);
  return <ChoiceGame ctx={ctx} build={build} cls="ev-winter" />;
}

function MidnightRace({ ctx }: { ctx: GameContext }) {
  const { t } = useI18n();
  const count = ctx.pick(2, 3, 4);
  const build = useMemo(() => (rand: () => number, lang: Lang): QRound[] => {
    // UTC offset (hours) on New Year's Eve, from the browser's time zone data.
    const at = new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31, 12));
    const offset = (zone: string) => {
      const l = local(zone, at);
      let diff = l.min / 60 - 12;
      if (l.day !== 31) diff += l.day === 1 ? 24 : -24;
      return diff;
    };
    const pool = CITIES.filter((c) => ctx.difficulty === 'hard' || !c.odd);
    return pickSpread(pool, count, (c) => offset(c.zone), ctx.pick(3, 1, 0.25), rand).map((set) => {
      const first = set.reduce((a, b) => (offset(a.zone) > offset(b.zone) ? a : b));
      return {
        prompt: t('wm.q'),
        answer: first.zone,
        stamp: first.a2,
        choices: set.map((c) => ({
          key: c.zone, a2: c.a2,
          label: <b>{lang === 'vi' && c.vi ? c.vi : c.name}</b>,
          reveal: t('wm.at', { t: hhmm(24 - offset(c.zone)) }),
        })),
      };
    });
  }, [ctx.difficulty, count, t]); // eslint-disable-line react-hooks/exhaustive-deps
  return <ChoiceGame ctx={ctx} build={build} cls="ev-winter" />;
}

const FROST_MS = 12_000;

function FrostedFlags({ ctx }: { ctx: GameContext }) {
  const { t, lang } = useI18n();
  const OPTIONS = ctx.pick(3, 4, 4);
  const rounds = useMemo(() => {
    const rand = mulberry32(ctx.seed);
    const pool = CAPITALS.filter((c) => ctx.difficulty !== 'easy' || c.tier === 1).map((c) => c.a2);
    return shuffle(pool, rand).slice(0, ROUNDS).map((a2) => {
      const region = continentOf(a2);
      const same = pool.filter((x) => x !== a2 && continentOf(x) === region);
      const src = ctx.difficulty === 'hard' && same.length >= OPTIONS ? same : pool.filter((x) => x !== a2);
      return { a2, options: shuffle([a2, ...shuffle(src, rand).slice(0, OPTIONS - 1)], rand) };
    });
  }, [ctx.seed, ctx.difficulty, OPTIONS]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [gain, setGain] = useState(0);
  const [score, setScore] = useState(0);
  const [stamps, setStamps] = useState<string[]>([]);
  const [melt, setMelt] = useState(0);
  const start = useRef(0);

  useEffect(() => {
    start.current = performance.now();
    setMelt(0);
    let raf = 0;
    const tick = () => {
      const m = Math.min(1, (performance.now() - start.current) / FROST_MS);
      setMelt(m);
      if (m < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [idx]);

  const r = rounds[idx];
  const shown = picked ? 1 : melt;
  const choose = (a2: string) => {
    if (picked) return;
    setPicked(a2);
    const ok = a2 === r.a2;
    ctx.hit(ok);
    const pts = ok ? Math.round(100 - 70 * melt) : 0;
    setGain(pts);
    setScore((s) => s + pts);
    if (ok) setStamps((s) => [...s, a2]);
  };
  const next = () => {
    if (idx + 1 >= rounds.length) {
      ctx.finish({ points: score, stamps, meta: { right: stamps.length } }, { score: String(score), subtitle: `${stamps.length} / ${rounds.length}` });
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
  };

  return (
    <div className="game-layout" style={{ gridTemplateColumns: 'minmax(0,1fr) 240px' }}>
      <div className="card ev-card ev-winter">
        <h2 className="ev-q">{t('wf.q')}</h2>
        <div className="frost-wrap">
          <img src={flagUrl(r.a2)} alt="" style={{ filter: `blur(${(1 - shown) * 16}px) saturate(${0.3 + shown * 0.7})` }} />
          <div className="frost" style={{ opacity: (1 - shown) * 0.85 }} />
          <div className="frost-bar"><i style={{ width: `${(1 - melt) * 100}%` }} /></div>
        </div>
        <div className="ev-choices" style={{ gridTemplateColumns: `repeat(${OPTIONS === 3 ? 3 : 2}, minmax(0, 1fr))` }}>
          {r.options.map((a2) => (
            <button key={a2} className={`option ev-opt ${picked ? (a2 === r.a2 ? 'right' : a2 === picked ? 'wrong' : 'dim') : ''}`} disabled={!!picked} onClick={() => choose(a2)}>
              <b>{countryName(a2, lang)}</b>
            </button>
          ))}
        </div>
        {picked && (
          <div className="row" style={{ justifyContent: 'center', marginTop: 14, gap: 12 }}>
            <b className={picked === r.a2 ? 'pill-good' : 'pill-bad'}>{picked === r.a2 ? t('wf.pts', { n: gain }) : t('ev.wrong')}</b>
            <button className="btn btn-primary btn-sm" onClick={next}>{t('common.next')} →</button>
          </div>
        )}
      </div>
      <aside className="side">
        <div className="row">
          <div className="stat-box" style={{ flex: 1 }}><small>{t('ev.round')}</small><b>{idx + 1} / {rounds.length}</b></div>
          <div className="stat-box" style={{ flex: 1 }}><small>{t('common.score')}</small><b>{score}</b></div>
        </div>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Lunar New Year                                                      */
/* ------------------------------------------------------------------ */

function LanternCapitals({ ctx }: { ctx: GameContext }) {
  const { t } = useI18n();
  const OPTIONS = ctx.pick(3, 4, 4);
  const build = useMemo(() => (rand: () => number, lang: Lang): QRound[] => {
    const pool = CAPITALS.filter((c) => ctx.difficulty !== 'easy' || c.tier === 1);
    return shuffle(pool, rand).slice(0, ROUNDS).map((c) => {
      const region = continentOf(c.a2);
      const same = pool.filter((x) => x.a2 !== c.a2 && continentOf(x.a2) === region);
      const src = ctx.difficulty === 'hard' && same.length >= OPTIONS ? same : pool.filter((x) => x.a2 !== c.a2);
      const opts = shuffle([c, ...shuffle(src, rand).slice(0, OPTIONS - 1)], rand);
      return {
        prompt: t('ll.q'),
        head: (
          <div className="lantern" aria-hidden={false}>
            <svg viewBox="0 0 120 150" width="120" height="150" aria-hidden>
              <path d="M60 0v18" stroke="#c9a24a" strokeWidth="2" />
              <rect x="40" y="16" width="40" height="8" rx="2" fill="#c9a24a" />
              <ellipse cx="60" cy="74" rx="48" ry="52" fill="#d7263d" />
              <path d="M60 22c-22 10-22 94 0 104M60 22c22 10 22 94 0 104M60 22v104" stroke="#8c1022" strokeWidth="1.5" fill="none" opacity=".7" />
              <rect x="40" y="124" width="40" height="8" rx="2" fill="#c9a24a" />
              <path d="M52 132v16M60 132v18M68 132v16" stroke="#f2b134" strokeWidth="2" />
            </svg>
            <b className="lantern-text">{capitalName(c, lang)}</b>
          </div>
        ),
        answer: c.a2,
        stamp: c.a2,
        choices: opts.map((o) => ({ key: o.a2, a2: o.a2, label: <b>{countryName(o.a2, lang)}</b>, reveal: capitalName(o, lang) })),
      };
    });
  }, [ctx.difficulty, OPTIONS, t]);
  return <ChoiceGame ctx={ctx} build={build} cls="ev-lunar" />;
}

function RedEnvelopes({ ctx }: { ctx: GameContext }) {
  const { t } = useI18n();
  const stats = useCached(cacheKeys.stats(), TTL.day, cachedApi.stats);
  const ratio = ctx.pick(3, 1.6, 1.2);
  const build = useMemo(() => {
    const data = stats.data;
    return (rand: () => number, lang: Lang): QRound[] | null => {
      if (!data) return null;
      const ind = (slug: string) => data.indicators.find((i) => i.slug === slug)?.values ?? {};
      const metrics = { population: ind('population'), gdp: ind('gdp') };
      const pool = CAPITALS.map((c) => c.a2).filter((a2) => metrics.population[a2] && metrics.gdp[a2]);
      const nf = (n: number, k: 'population' | 'gdp') => {
        const f = (x: number) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 1 }).format(x);
        const s = n >= 1e12 ? `${f(n / 1e12)}T` : n >= 1e9 ? `${f(n / 1e9)}B` : `${f(n / 1e6)}M`;
        return k === 'gdp' ? `$${s}` : s;
      };
      const out: QRound[] = [];
      let guard = 0;
      while (out.length < ROUNDS && guard++ < 5000) {
        const k: 'population' | 'gdp' = rand() < 0.5 ? 'population' : 'gdp';
        const [a, b] = shuffle(pool, rand).slice(0, 2);
        const va = metrics[k][a];
        const vb = metrics[k][b];
        if (Math.max(va, vb) / Math.min(va, vb) < ratio) continue;
        const win = va > vb ? a : b;
        out.push({
          prompt: t(`le.q.${k}`),
          answer: win,
          stamp: win,
          choices: [a, b].map((x) => ({
            key: x, a2: x,
            label: <span className="envelope"><b>{countryName(x, lang)}</b></span>,
            reveal: nf(metrics[k][x], k),
          })),
        });
      }
      return out;
    };
  }, [stats.data, ratio, t]);
  return <ChoiceGame ctx={ctx} build={build} cls="ev-lunar" />;
}

function FirstSunrise({ ctx }: { ctx: GameContext }) {
  const { t } = useI18n();
  const count = ctx.pick(2, 3, 4);
  const build = useMemo(() => (rand: () => number, lang: Lang): QRound[] => {
    // Early February: declination about −16°. Sunrise (UTC hours) = solar noon − half the day.
    const sunrise = (c: Capital) => 12 - c.lon / 15 - dayLength(c.lat, -16) / 2;
    const pool = CAPITALS.filter((c) => ctx.difficulty !== 'easy' || c.tier === 1);
    return pickSpread(pool, count, sunrise, ctx.pick(1.5, 0.6, 0.25), rand).map((set) => {
      const first = set.reduce((a, b) => (sunrise(a) < sunrise(b) ? a : b));
      return {
        prompt: t('ls.q'),
        answer: first.a2,
        stamp: first.a2,
        choices: set.map((c) => ({ key: c.a2, a2: c.a2, label: capLabel(c, lang), reveal: t('ls.at', { t: hhmm(sunrise(c)) }) })),
      };
    });
  }, [ctx.difficulty, count, t]); // eslint-disable-line react-hooks/exhaustive-deps
  return <ChoiceGame ctx={ctx} build={build} cls="ev-lunar" />;
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */

const page = (slug: string, rules: string[], Game: (p: { ctx: GameContext }) => ReactNode) =>
  function EventPage() {
    return (
      <GameShell slug={slug} rules={[...rules, 'ev.rules.common']}>
        {(ctx) => <Game key={ctx.runId} ctx={ctx} />}
      </GameShell>
    );
  };

export const LongestNightPage = page('winter-night', ['wn.rules.1', 'wn.rules.2'], LongestNight);
export const MidnightRacePage = page('winter-midnight', ['wm.rules.1', 'wm.rules.2'], MidnightRace);
export const FrostedFlagsPage = page('winter-frost', ['wf.rules.1', 'wf.rules.2'], FrostedFlags);
export const LanternCapitalsPage = page('lunar-lantern', ['ll.rules.1'], LanternCapitals);
export const RedEnvelopesPage = page('lunar-envelope', ['le.rules.1'], RedEnvelopes);
export const FirstSunrisePage = page('lunar-sunrise', ['ls.rules.1', 'ls.rules.2'], FirstSunrise);
