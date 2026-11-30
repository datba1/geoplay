'use client';

import { useEffect, useMemo, useState } from 'react';
import { geoAzimuthalEqualArea, geoPath } from 'd3-geo';
import { useI18n } from '@/lib/i18n';
import { addGameText } from '@/lib/gameText';
import { countryName, flagUrl, loadWorld, type World } from '@/lib/geo';
import { CAPITALS, capitalName } from '@/lib/capitals';
import { CONTINENTS } from '@/lib/continents';
import { cachedApi, cacheKeys } from '@/lib/api';
import { TTL, useCached } from '@/lib/cache';
import { mulberry32, shuffle } from '@/lib/rng';
import { useProgress } from '@/lib/progress';
import { GameShell, type GameContext } from '@/components/GameShell';

addGameText({
  en: {
    'jn.rules.1': 'Choose one of four destinations. Each journey has five checkpoints about that country.',
    'jn.rules.2': 'Answer at least three checkpoints right to arrive and get a passport stamp. Each right answer is worth 200 points.',
    'jn.rules.3': 'Easy shows three answers. Hard picks look-alike answers from the same continent.',
    'jn.pick': 'Where to next?', 'jn.pickSub': 'Your passport shows how many times you have entered each country.',
    'jn.entries': '{n}× entered', 'jn.new': 'New country', 'jn.go': 'Travel',
    'jn.leg.flag': 'Border control: which flag flies over {name}?',
    'jn.leg.capital': 'The train goes to the capital. Which city is it?',
    'jn.leg.shape': 'From the plane window: which outline is {name}?',
    'jn.leg.neighbour': 'A day trip across the border. Which country is a neighbour?',
    'jn.leg.island': '{name} has no land borders. Which continent is it in?',
    'jn.leg.life': 'At the market: about how many people live in {name}?',
    'jn.leg.continent': 'Which continent is {name} in?',
    'jn.step.flag': 'Flag', 'jn.step.capital': 'Capital', 'jn.step.shape': 'Shape', 'jn.step.neighbour': 'Neighbours', 'jn.step.life': 'Life',
    'jn.right': 'Right!', 'jn.wrong': 'Not this time.', 'jn.arrived': 'Welcome to {name}!', 'jn.turned': 'Turned back at the border',
    'jn.arrivedSub': 'Stamped. You have now entered {n}×.', 'jn.turnedSub': 'Answer three checkpoints to get in next time.',
    'jn.million': '{n} million', 'jn.billion': '{n} billion', 'jn.thousand': '{n} thousand',
  },
  vi: {
    'jn.rules.1': 'Chọn một trong bốn điểm đến. Mỗi hành trình có năm trạm về nước đó.',
    'jn.rules.2': 'Trả lời đúng ít nhất ba trạm để nhập cảnh và nhận dấu hộ chiếu. Mỗi câu đúng được 200 điểm.',
    'jn.rules.3': 'Mức Dễ có ba đáp án. Mức Khó chọn đáp án na ná từ cùng châu lục.',
    'jn.pick': 'Đi đâu tiếp?', 'jn.pickSub': 'Hộ chiếu cho biết bạn đã nhập cảnh mỗi nước bao nhiêu lần.',
    'jn.entries': 'Đã đến {n} lần', 'jn.new': 'Nước mới', 'jn.go': 'Lên đường',
    'jn.leg.flag': 'Cửa khẩu: lá cờ nào tung bay ở {name}?',
    'jn.leg.capital': 'Tàu chạy về thủ đô. Đó là thành phố nào?',
    'jn.leg.shape': 'Nhìn qua cửa sổ máy bay: hình nào là {name}?',
    'jn.leg.neighbour': 'Một chuyến đi qua biên giới. Nước nào là láng giềng?',
    'jn.leg.island': '{name} không có biên giới trên bộ. Nước này ở châu lục nào?',
    'jn.leg.life': 'Ở chợ: {name} có khoảng bao nhiêu người?',
    'jn.leg.continent': '{name} ở châu lục nào?',
    'jn.step.flag': 'Quốc kỳ', 'jn.step.capital': 'Thủ đô', 'jn.step.shape': 'Hình dạng', 'jn.step.neighbour': 'Láng giềng', 'jn.step.life': 'Đời sống',
    'jn.right': 'Đúng rồi!', 'jn.wrong': 'Lần này chưa đúng.', 'jn.arrived': 'Chào mừng đến {name}!', 'jn.turned': 'Bị trả về ở biên giới',
    'jn.arrivedSub': 'Đã đóng dấu. Bạn đã nhập cảnh {n} lần.', 'jn.turnedSub': 'Đúng ba trạm để được vào lần sau.',
    'jn.million': '{n} triệu', 'jn.billion': '{n} tỷ', 'jn.thousand': '{n} nghìn',
  },
});

type LegKind = 'flag' | 'capital' | 'shape' | 'neighbour' | 'life';
const LEGS: LegKind[] = ['flag', 'capital', 'shape', 'neighbour', 'life'];
interface Option { key: string; label?: string; a2?: string }
interface Leg { kind: LegKind; prompt: string; options: Option[]; answer: string }

const continentOf = (a2: string) => CONTINENTS.find((c) => c.codes.includes(a2));

export function Journey({ ctx }: { ctx: GameContext }) {
  const { t, lang } = useI18n();
  const { progress } = useProgress();
  const [world, setWorld] = useState<World | null>(null);
  const stats = useCached(cacheKeys.stats(), TTL.day, cachedApi.stats);
  const [dest, setDest] = useState<string | null>(null);
  const [legIdx, setLegIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const [done, setDone] = useState(false);
  const OPTIONS = ctx.pick(3, 4, 4);

  useEffect(() => { loadWorld().then(setWorld); }, []);

  // Destinations: countries with a known capital that are on the map.
  const offers = useMemo(() => {
    if (!world) return [];
    const rand = mulberry32(ctx.seed);
    const pool = CAPITALS.filter((c) => world.byA2.has(c.a2) && (ctx.difficulty !== 'easy' || c.tier === 1));
    return shuffle(pool, rand).slice(0, 4).map((c) => c.a2);
  }, [world, ctx.seed, ctx.difficulty]);

  const pop = stats.data?.indicators.find((i) => i.slug === 'population')?.values;

  const legs = useMemo<Leg[]>(() => {
    if (!dest || !world) return [];
    const rand = mulberry32(ctx.seed ^ dest.charCodeAt(0) * 977 ^ dest.charCodeAt(1));
    const name = countryName(dest, lang);
    const cont = continentOf(dest);
    // Distractors: same continent on Hard, anywhere otherwise.
    const near = (pool: string[]) => {
      const same = pool.filter((a2) => a2 !== dest && continentOf(a2)?.id === cont?.id);
      const any = pool.filter((a2) => a2 !== dest);
      const src = ctx.difficulty === 'hard' && same.length >= OPTIONS - 1 ? same : any;
      return shuffle(src, rand).slice(0, OPTIONS - 1);
    };
    const mapCodes = world.countries.map((c) => c.a2).filter((a2) => continentOf(a2));
    const mix = (answer: Option, others: Option[]) => shuffle([answer, ...others], rand);
    const out: Leg[] = [];

    out.push({ kind: 'flag', prompt: t('jn.leg.flag', { name }), answer: dest, options: mix({ key: dest, a2: dest }, near(mapCodes).map((a2) => ({ key: a2, a2 }))) });

    const cap = CAPITALS.find((c) => c.a2 === dest)!;
    const capOthers = near(CAPITALS.map((c) => c.a2)).map((a2) => CAPITALS.find((c) => c.a2 === a2)!);
    out.push({
      kind: 'capital', prompt: t('jn.leg.capital'), answer: cap.a2,
      options: mix({ key: cap.a2, label: capitalName(cap, lang) }, capOthers.map((c) => ({ key: c.a2, label: capitalName(c, lang) }))),
    });

    out.push({ kind: 'shape', prompt: t('jn.leg.shape', { name }), answer: dest, options: mix({ key: dest, a2: dest }, near(mapCodes).map((a2) => ({ key: a2, a2 }))) });

    const nbrs = [...(world.neighbors.get(dest) ?? [])].filter((n) => n !== dest && continentOf(n));
    if (nbrs.length) {
      const yes = nbrs[Math.floor(rand() * nbrs.length)];
      const not = shuffle(mapCodes.filter((a2) => a2 !== dest && !nbrs.includes(a2) && (ctx.difficulty === 'easy' || continentOf(a2)?.id === cont?.id)), rand).slice(0, OPTIONS - 1);
      out.push({ kind: 'neighbour', prompt: t('jn.leg.neighbour'), answer: yes, options: mix({ key: yes, a2: yes, label: countryName(yes, lang) }, not.map((a2) => ({ key: a2, a2, label: countryName(a2, lang) }))) });
    } else {
      const others = shuffle(CONTINENTS.filter((c) => c.id !== cont!.id), rand).slice(0, OPTIONS - 1);
      out.push({ kind: 'neighbour', prompt: t('jn.leg.island', { name }), answer: cont!.id, options: mix({ key: cont!.id, label: cont!.name[lang] }, others.map((c) => ({ key: c.id, label: c.name[lang] }))) });
    }

    const p = pop?.[dest];
    if (p) {
      // Wrong answers: ×4 and ÷4 steps away, so the order of magnitude matters.
      const factors = shuffle([0.2, 0.4, 2.5, 5, 10, 0.1], rand).slice(0, OPTIONS - 1);
      const fmt = (n: number) => {
        const f = (x: number) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: x < 10 ? 1 : 0 }).format(x);
        return n >= 1e9 ? t('jn.billion', { n: f(n / 1e9) }) : n >= 1e6 ? t('jn.million', { n: f(n / 1e6) }) : t('jn.thousand', { n: f(n / 1e3) });
      };
      out.push({
        kind: 'life', prompt: t('jn.leg.life', { name }), answer: 'x1',
        options: mix({ key: 'x1', label: fmt(p) }, factors.map((f) => ({ key: `x${f}`, label: fmt(p * f) }))),
      });
    } else {
      const others = shuffle(CONTINENTS.filter((c) => c.id !== cont!.id), rand).slice(0, OPTIONS - 1);
      out.push({ kind: 'life', prompt: t('jn.leg.continent', { name }), answer: cont!.id, options: mix({ key: cont!.id, label: cont!.name[lang] }, others.map((c) => ({ key: c.id, label: c.name[lang] }))) });
    }
    return out;
  }, [dest, world, ctx.seed, ctx.difficulty, lang, pop]); // eslint-disable-line react-hooks/exhaustive-deps

  const shapes = useMemo(() => {
    const m = new Map<string, string>();
    if (!world) return m;
    for (const leg of legs.filter((l) => l.kind === 'shape')) {
      for (const o of leg.options) {
        const c = world.byA2.get(o.a2!);
        if (!c) continue;
        const proj = geoAzimuthalEqualArea().rotate([-c.centroid[0], -c.centroid[1]]).fitExtent([[8, 8], [92, 92]], c.feature);
        m.set(o.a2!, geoPath(proj)(c.feature) ?? '');
      }
    }
    return m;
  }, [legs, world]);

  if (!world) return <div className="card muted">{t('common.loading')}</div>;

  if (!dest) {
    return (
      <div className="card jn-pick">
        <h2>{t('jn.pick')}</h2>
        <p className="muted">{t('jn.pickSub')}</p>
        <div className="jn-offers">
          {offers.map((a2) => {
            const n = progress.stampLog?.[a2]?.n ?? (progress.stamps.includes(a2) ? 1 : 0);
            return (
              <button key={a2} className="jn-offer" onClick={() => setDest(a2)}>
                <img src={flagUrl(a2)} alt="" />
                <b>{countryName(a2, lang)}</b>
                <span className={`chip ${n ? 'chip-on' : ''}`}>{n ? t('jn.entries', { n }) : t('jn.new')}</span>
                <span className="btn btn-primary btn-sm">{t('jn.go')}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const leg = legs[legIdx];
  const choose = (key: string) => {
    if (picked) return;
    setPicked(key);
    const ok = key === leg.answer;
    ctx.hit(ok);
    if (ok) setRight((r) => r + 1);
  };
  const arrived = right >= 3;
  const next = () => {
    if (legIdx + 1 < legs.length) {
      setLegIdx((i) => i + 1);
      setPicked(null);
      return;
    }
    setDone(true);
    ctx.finish(
      { points: right * 200, stamps: arrived ? [dest] : [], meta: { dest, right }, flags: right === 5 ? { 'jn-perfect': true } : undefined },
      { score: String(right * 200), subtitle: arrived ? t('jn.arrived', { name: countryName(dest, lang) }) : t('jn.turned') },
    );
  };

  return (
    <div className="card jn-card">
      <div className="jn-route">
        {LEGS.map((k, i) => (
          <span key={k} className={`jn-stop ${i < legIdx || (i === legIdx && picked) ? 'past' : ''} ${i === legIdx ? 'now' : ''}`}>
            <i />{t(`jn.step.${k}`)}
          </span>
        ))}
        <span className="jn-dest"><img src={flagUrl(dest)} alt="" width={22} /> {countryName(dest, lang)}</span>
      </div>

      {leg && !done && (
        <>
          <h2 className="jn-q">{leg.prompt}</h2>
          <div className={`jn-options kind-${leg.kind}`} style={{ gridTemplateColumns: `repeat(${Math.min(leg.options.length, 4)}, minmax(0, 1fr))` }}>
            {leg.options.map((o) => {
              const state = picked ? (o.key === leg.answer ? 'right' : o.key === picked ? 'wrong' : 'dim') : '';
              return (
                <button key={o.key} className={`option jn-opt ${state}`} disabled={!!picked} onClick={() => choose(o.key)}>
                  {leg.kind === 'flag' && <img src={flagUrl(o.a2!)} alt="" className="jn-flag" />}
                  {leg.kind === 'shape' && (
                    <svg viewBox="0 0 100 100" className="jn-shape"><path d={shapes.get(o.a2!) ?? ''} /></svg>
                  )}
                  {leg.kind === 'neighbour' && o.a2 && <img src={flagUrl(o.a2)} alt="" width={28} />}
                  {o.label && <b>{o.label}</b>}
                  {picked && (leg.kind === 'flag' || leg.kind === 'shape') && <small className="muted">{countryName(o.a2!, lang)}</small>}
                </button>
              );
            })}
          </div>
          {picked && (
            <div className="row" style={{ justifyContent: 'center', marginTop: 14, gap: 12 }}>
              <b className={picked === leg.answer ? 'pill-good' : 'pill-bad'}>{picked === leg.answer ? t('jn.right') : t('jn.wrong')}</b>
              <button className="btn btn-primary btn-sm" onClick={next}>{t('common.next')} →</button>
            </div>
          )}
        </>
      )}
      {done && (
        <div className="jn-end">
          <img src={flagUrl(dest)} alt="" />
          <h2>{arrived ? t('jn.arrived', { name: countryName(dest, lang) }) : t('jn.turned')}</h2>
          <p className="muted">{arrived ? t('jn.arrivedSub', { n: progress.stampLog?.[dest]?.n ?? 1 }) : t('jn.turnedSub')}</p>
        </div>
      )}
    </div>
  );
}

export function JourneyPage() {
  return (
    <GameShell slug="journey" rules={['jn.rules.1', 'jn.rules.2', 'jn.rules.3']}>
      {(ctx) => <Journey key={ctx.runId} ctx={ctx} />}
    </GameShell>
  );
}
