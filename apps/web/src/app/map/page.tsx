'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { geoEqualEarth, geoGraticule10, geoPath } from 'd3-geo';
import { useI18n } from '@/lib/i18n';
import { useProgress } from '@/lib/progress';
import { cachedApi, cacheKeys } from '@/lib/api';
import { TTL, useCached } from '@/lib/cache';
import { countryName, flagUrl, loadWorld, type World } from '@/lib/geo';
import { CONTINENTS, PASSPORT_COUNTRIES, TOTAL_COUNTRIES, type ContinentId } from '@/lib/continents';
import { PassportBook } from '@/components/PassportBook';

const W = 960;
const H = 500;

type Mode = 'continent' | 'population' | 'gdp' | 'gdppc' | 'area' | 'density' | 'passport';
const MODES: Mode[] = ['continent', 'passport', 'population', 'gdp', 'gdppc', 'area', 'density'];

const CONTINENT_COLORS: Record<ContinentId, string> = {
  asia: '#e07a5f', europe: '#5b8def', africa: '#e0a340', 'north-america': '#4fb286', 'south-america': '#a77fd6', oceania: '#3fb2c4',
};
/** Sequential ramp, low → high. */
const RAMP = ['#1b2a4a', '#1f4e6b', '#22728a', '#3a9a8f', '#7bbf7a', '#d6c95a', '#f5a742'];

/** Rough lon/lat boxes to zoom to (overseas territories would stretch a computed box). */
const BOXES: Record<ContinentId, [[number, number], [number, number]]> = {
  asia: [[25, -11], [150, 56]],
  europe: [[-25, 34], [45, 71]],
  africa: [[-19, -36], [52, 38]],
  'north-america': [[-168, 6], [-52, 74]],
  'south-america': [[-82, -56], [-34, 13]],
  oceania: [[110, -48], [180, 2]],
};

const continentOf = (a2: string) => CONTINENTS.find((c) => c.codes.includes(a2))?.id ?? null;

interface View { k: number; x: number; y: number }

export default function WorldMapPage() {
  const { t, lang } = useI18n();
  const { progress, setFlag } = useProgress();
  const [world, setWorld] = useState<World | null>(null);
  const [mode, setMode] = useState<Mode>('continent');
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const [hover, setHover] = useState<{ a2: string; x: number; y: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const stats = useCached(cacheKeys.stats(), TTL.day, cachedApi.stats);

  useEffect(() => { loadWorld().then(setWorld); }, []);

  const projection = useMemo(() => geoEqualEarth().fitExtent([[8, 8], [W - 8, H - 8]], { type: 'Sphere' }), []);
  const path = useMemo(() => geoPath(projection), [projection]);
  const shapes = useMemo(
    () => (world ? world.countries.map((c) => ({ a2: c.a2, d: path(c.feature) ?? '' })) : []),
    [world, path],
  );
  const sphere = useMemo(() => path({ type: 'Sphere' }) ?? '', [path]);
  const grat = useMemo(() => path(geoGraticule10()) ?? '', [path]);

  /* ---------- values per mode ---------- */
  const values = useMemo(() => {
    const out = new Map<string, number>();
    if (!world) return out;
    const ind = (slug: string) => stats.data?.indicators.find((i) => i.slug === slug)?.values ?? {};
    const pop = ind('population');
    const gdp = ind('gdp');
    for (const c of world.countries) {
      const v =
        mode === 'population' ? pop[c.a2]
        : mode === 'gdp' ? gdp[c.a2]
        : mode === 'gdppc' ? (gdp[c.a2] && pop[c.a2] ? gdp[c.a2] / pop[c.a2] : undefined)
        : mode === 'area' ? c.areaKm2
        : mode === 'density' ? (pop[c.a2] ? pop[c.a2] / c.areaKm2 : undefined)
        : undefined;
      if (v !== undefined && Number.isFinite(v) && v > 0) out.set(c.a2, v);
    }
    return out;
  }, [world, stats.data, mode]);

  // Quantile buckets so a few giants don't flatten everyone else.
  const breaks = useMemo(() => {
    const sorted = [...values.values()].sort((a, b) => a - b);
    if (!sorted.length) return [];
    return RAMP.map((_, i) => sorted[Math.floor((i / RAMP.length) * sorted.length)]);
  }, [values]);
  const bucket = (v: number) => {
    let i = 0;
    while (i + 1 < breaks.length && v >= breaks[i + 1]) i++;
    return i;
  };

  const fill = (a2: string) => {
    if (mode === 'continent') {
      const c = continentOf(a2);
      return c ? CONTINENT_COLORS[c] : '#3a4157';
    }
    if (mode === 'passport') {
      if (!PASSPORT_COUNTRIES.has(a2)) return '#2a3045';
      const n = progress.stampLog?.[a2]?.n ?? (progress.stamps.includes(a2) ? 1 : 0);
      return n >= 6 ? '#e0b84a' : n >= 3 ? '#b8c2d6' : n >= 1 ? '#c07a45' : '#3a4157';
    }
    const v = values.get(a2);
    return v === undefined ? '#2a3045' : RAMP[bucket(v)];
  };

  const nf = (n: number) => {
    const f = (x: number, d = 1) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: d }).format(x);
    if (mode === 'gdp' || mode === 'gdppc') return n >= 1e12 ? `$${f(n / 1e12)}T` : n >= 1e9 ? `$${f(n / 1e9)}B` : n >= 1e6 ? `$${f(n / 1e6)}M` : `$${f(n, 0)}`;
    if (mode === 'area') return `${f(n, 0)} km²`;
    if (mode === 'density') return `${f(n, 0)} / km²`;
    return n >= 1e9 ? `${f(n / 1e9, 2)}B` : n >= 1e6 ? `${f(n / 1e6)}M` : f(n, 0);
  };

  /* ---------- zoom & pan ---------- */
  const clamp = (v: View): View => {
    const k = Math.min(12, Math.max(1, v.k));
    const minX = W - W * k;
    const minY = H - H * k;
    return { k, x: Math.min(0, Math.max(minX, v.x)), y: Math.min(0, Math.max(minY, v.y)) };
  };
  const zoomAt = (factor: number, cx = W / 2, cy = H / 2) =>
    setView((v) => {
      const k = Math.min(12, Math.max(1, v.k * factor));
      const f = k / v.k;
      return clamp({ k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f });
    });
  const toSvg = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] as const;
  };
  const fitBox = (id: ContinentId) => {
    const [[x0, y0], [x1, y1]] = BOXES[id];
    const pts: [number, number][] = [];
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
      const p = projection([x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * j) / 8]);
      if (p) pts.push(p);
    }
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const bx = Math.min(...xs), by = Math.min(...ys), bw = Math.max(...xs) - bx, bh = Math.max(...ys) - by;
    const k = Math.min(W / bw, H / bh) * 0.92;
    setView(clamp({ k, x: W / 2 - (bx + bw / 2) * k, y: H / 2 - (by + bh / 2) * k }));
  };

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [x, y] = toSvg(e);
      zoomAt(e.deltaY < 0 ? 1.25 : 0.8, x, y);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) {
      const r = svgRef.current!.getBoundingClientRect();
      const dx = ((e.clientX - d.x) / r.width) * W;
      const dy = ((e.clientY - d.y) / r.height) * H;
      if (Math.abs(dx) + Math.abs(dy) > 3) {
        if (!d.moved) svgRef.current!.setPointerCapture(e.pointerId);
        d.moved = true;
        setHover(null);
      }
      if (d.moved) setView((v) => clamp({ ...v, x: d.vx + dx, y: d.vy + dy }));
    }
  };
  const onUp = () => { setTimeout(() => (drag.current = null), 0); };

  const pickCountry = (a2: string) => {
    if (drag.current?.moved) return;
    if (PASSPORT_COUNTRIES.has(a2)) {
      setOpen(a2);
      setFlag('map-open');
    }
  };
  const randomCountry = () => {
    const all = [...PASSPORT_COUNTRIES];
    setOpen(all[Math.floor(Math.random() * all.length)]);
  };

  const order = useMemo(() => CONTINENTS.flatMap((c) => c.codes), []);
  const stamped = progress.stamps.filter((s) => PASSPORT_COUNTRIES.has(s)).length;
  const hv = hover ? values.get(hover.a2) : undefined;

  return (
    <div className="container wmap-page">
      <div className="game-top">
        <h1>{t('map.title')}</h1>
        <span className="chip">{t('map.count', { total: TOTAL_COUNTRIES, n: stamped })}</span>
        <span className="spacer" />
        <button className="btn btn-sm" onClick={randomCountry}>🎲 {t('map.random')}</button>
      </div>

      <div className="tabs wmap-modes">
        {MODES.map((m) => (
          <button key={m} className={`tab ${mode === m ? 'active' : ''}`} onClick={() => setMode(m)}>{t(`map.mode.${m}`)}</button>
        ))}
      </div>

      <div className="card wmap-card">
        <div className="wmap-zoom">
          <button className="icon-btn" onClick={() => zoomAt(1.5)} aria-label={t('map.zoomIn')}>+</button>
          <button className="icon-btn" onClick={() => zoomAt(1 / 1.5)} aria-label={t('map.zoomOut')}>−</button>
          <button className="icon-btn" onClick={() => setView({ k: 1, x: 0, y: 0 })} aria-label={t('map.reset')}>⤢</button>
        </div>
        <svg
          ref={svgRef}
          className="wmap"
          viewBox={`0 0 ${W} ${H}`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={() => { setHover(null); onUp(); }}
        >
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            <path d={sphere} className="wmap-sea" />
            <path d={grat} className="wmap-grat" style={{ strokeWidth: 0.5 / view.k }} />
            {shapes.map((s) => (
              <path
                key={s.a2}
                d={s.d}
                fill={fill(s.a2)}
                className={`wmap-c ${hover?.a2 === s.a2 ? 'hover' : ''} ${PASSPORT_COUNTRIES.has(s.a2) ? '' : 'nopp'}`}
                style={{ strokeWidth: 0.6 / view.k }}
                onPointerMove={(e) => { if (!drag.current?.moved) { const r = svgRef.current!.getBoundingClientRect(); setHover({ a2: s.a2, x: e.clientX - r.left, y: e.clientY - r.top }); } }}
                onClick={() => pickCountry(s.a2)}
              />
            ))}
          </g>
        </svg>
        {hover && (
          <div className="wmap-tip" style={{ left: hover.x + 14, top: hover.y + 10 }}>
            <img src={flagUrl(hover.a2)} alt="" width={20} />
            <b>{countryName(hover.a2, lang)}</b>
            {mode === 'passport' && PASSPORT_COUNTRIES.has(hover.a2) && (
              <span className="muted small">{t('map.entries', { n: progress.stampLog?.[hover.a2]?.n ?? (progress.stamps.includes(hover.a2) ? 1 : 0) })}</span>
            )}
            {hv !== undefined && <span className="muted small">{nf(hv)}</span>}
            {mode === 'continent' && continentOf(hover.a2) && (
              <span className="muted small">{CONTINENTS.find((c) => c.id === continentOf(hover.a2))!.name[lang]}</span>
            )}
          </div>
        )}

        {/* legend */}
        <div className="wmap-legend">
          {mode === 'continent' && CONTINENTS.map((c) => (
            <span key={c.id}><i style={{ background: CONTINENT_COLORS[c.id] }} />{c.name[lang]}</span>
          ))}
          {mode === 'passport' && (
            <>
              <span><i style={{ background: '#3a4157' }} />{t('map.pp.none')}</span>
              <span><i style={{ background: '#c07a45' }} />{t('tier.bronze')}</span>
              <span><i style={{ background: '#b8c2d6' }} />{t('tier.silver')}</span>
              <span><i style={{ background: '#e0b84a' }} />{t('tier.gold')}</span>
            </>
          )}
          {mode !== 'continent' && mode !== 'passport' && (
            breaks.length ? (
              <div className="wmap-ramp">
                {RAMP.map((c, i) => (
                  <span key={c}><i style={{ background: c }} />{nf(breaks[i])}+</span>
                ))}
              </div>
            ) : <span className="muted small">{t('common.loading')}</span>
          )}
        </div>
      </div>

      <div className="wmap-continents">
        {CONTINENTS.map((c) => {
          const have = c.codes.filter((a2) => progress.stamps.includes(a2)).length;
          return (
            <button key={c.id} className="card wmap-cont" onClick={() => fitBox(c.id)} style={{ ['--acc' as string]: CONTINENT_COLORS[c.id] }}>
              <b>{c.name[lang]}</b>
              <span className="muted small">{t('map.contCount', { n: c.codes.length, have })}</span>
              <span className="bar"><i style={{ width: `${(have / c.codes.length) * 100}%` }} /></span>
            </button>
          );
        })}
      </div>

      <p className="muted small wmap-note">{t('map.note')}</p>

      {open && (
        <PassportBook code={open} order={order} onNavigate={setOpen} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
