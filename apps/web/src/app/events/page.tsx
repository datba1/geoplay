'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useProgress } from '@/lib/progress';
import { api } from '@/lib/api';
import { useCached } from '@/lib/cache';
import { EVENTS, eventWindow, gameOpensOn, previewOn, setPreview, todayKey, type EventWindow } from '@/lib/events';
import { gameMeta, gameName } from '@/lib/games';
import { CardArt } from '@/components/CardArt';
import { ItemTag } from '@/components/Medal';
import { play } from '@/lib/sound';

export default function EventsPage() {
  const { t } = useI18n();
  const [preview, setPrev] = useState(false);
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    setPrev(previewOn());
    setToday(todayKey());
  }, []);

  // Live event first, then the next one to start.
  const windows = useMemo(
    () => (today ? EVENTS.map((e) => eventWindow(e, today)).sort((a, b) => (a.status === b.status ? a.start.localeCompare(b.start) : a.status === 'live' ? -1 : 1)) : []),
    [today],
  );

  return (
    <div className="container events-page">
      <div className="game-top"><h1>{t('events.title')}</h1></div>
      <p className="muted" style={{ maxWidth: 640 }}>{t('events.intro')}</p>
      {windows.map((w) => <EventBlock key={w.def.id} w={w} preview={preview} today={today!} />)}
      <div className="card events-preview">
        <div>
          <b>{t('events.preview')}</b>
          <span className="muted small">{t('events.previewHint')}</span>
        </div>
        <button
          className={`switch ${preview ? 'on' : ''}`}
          role="switch"
          aria-checked={preview}
          aria-label={t('events.preview')}
          onClick={() => { setPreview(!preview); setPrev(!preview); }}
        ><span /></button>
      </div>
    </div>
  );
}

function EventBlock({ w, preview, today }: { w: EventWindow; preview: boolean; today: string }) {
  const { t, lang } = useI18n();
  const { progress, buyItem } = useProgress();
  const live = w.status === 'live';
  const mine = progress.events?.[w.key] ?? { tokens: 0, items: [], plays: 0 };
  const community = useCached(live ? `event.${w.key}` : null, 60_000, () => api.community(w.def.id, w.start));
  const plays = community.data?.plays ?? 0;
  const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(lang, { day: 'numeric', month: 'long' });
  const [bought, setBought] = useState<string | null>(null);

  return (
    <section className={`event-block ${live ? 'live' : ''}`} style={{ ['--ev' as string]: w.def.accent }}>
      <div className="event-hero">
        <EventScene id={w.def.id} />
        <div className="event-hero-text">
          <span className={`chip ${live ? 'chip-on' : ''}`}>
            {live ? t('events.live', { n: w.days }) : t('events.soon', { n: w.days })}
          </span>
          <h2>{w.def.name[lang]}</h2>
          <p className="event-dates">{fmt(w.start)} – {fmt(w.end)}</p>
          <p className="muted">{w.def.tagline[lang]}</p>
        </div>
        <div className="event-wallet">
          <span className="token-coin" aria-hidden>🪙</span>
          <b>{mine.tokens}</b>
          <span className="muted small">{t('events.tokens')}</span>
        </div>
      </div>

      <div className="event-grid">
        <div className="card event-games">
          <h3>{t('events.games')}</h3>
          <div className="event-game-list">
            {w.def.games.map((g) => {
              const opens = gameOpensOn(w, g.slug);
              const open = (live && today >= opens) || preview;
              const meta = gameMeta(g.slug)!;
              return (
                <div key={g.slug} className={`event-game ${open ? '' : 'locked'}`} style={{ ['--accent' as string]: meta.accent }}>
                  <CardArt slug={g.slug} />
                  <div>
                    <b>{t(gameName(g.slug))}</b>
                    <span className="muted small">{t(`game.${g.slug}.desc`)}</span>
                  </div>
                  {open ? (
                    <Link href={`/games/${g.slug}`} className="btn btn-primary btn-sm">{t('common.play')}</Link>
                  ) : (
                    <span className="chip">{t('events.opens', { date: fmt(opens) })}</span>
                  )}
                </div>
              );
            })}
          </div>
          <p className="muted small" style={{ marginBottom: 0 }}>{t('events.earn')}</p>
        </div>

        <div className="card event-goal">
          <h3>{t('events.community')}</h3>
          <p className="muted small">{t('events.communityHint', { goal: w.def.goal.toLocaleString(lang) })}</p>
          <div className="goal-bar"><i style={{ width: `${Math.min(100, (plays / w.def.goal) * 100)}%` }} /></div>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <b>{live ? plays.toLocaleString(lang) : '—'}</b>
            <span className="muted small">{w.def.goal.toLocaleString(lang)}</span>
          </div>
          {live && community.data && <span className="muted small">{t('events.players', { n: community.data.players })}</span>}
          {live && plays >= w.def.goal && <span className="chip chip-on">{t('events.goalDone')}</span>}
          <div className="divider" />
          <span className="muted small">{t('events.yourPlays', { n: mine.plays })}</span>
        </div>
      </div>

      <div className="card event-shop">
        <h3>{t('events.shop')}</h3>
        <p className="muted small">{live ? t('events.shopHint') : t('events.shopClosed')}</p>
        <div className="shop-items">
          {w.def.items.map((it) => {
            const owned = mine.items.includes(it.id);
            const can = live && !owned && mine.tokens >= it.cost;
            return (
              <div key={it.id} className={`shop-item ${owned ? 'owned' : ''} ${bought === it.id ? 'pop' : ''}`}>
                <ItemTag glyph={`ev-${it.id}`} locked={!owned} size={84} />
                <b>{it.name[lang]}</b>
                {owned ? (
                  <span className="chip chip-on">{t('events.owned')}</span>
                ) : (
                  <button
                    className="btn btn-sm"
                    disabled={!can}
                    onClick={() => { if (buyItem(w.key, it.id, it.cost)) { setBought(it.id); play('badge'); } }}
                  >
                    🪙 {it.cost}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** Painted header scene: snowy hills under the aurora, or lanterns over a spring night. */
function EventScene({ id }: { id: 'winter' | 'lunar' }) {
  return id === 'winter' ? (
    <svg className="event-scene" viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="ws" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0b1a3a" /><stop offset="1" stopColor="#21416e" /></linearGradient>
      </defs>
      <rect width="320" height="160" fill="url(#ws)" />
      <path d="M0 50 C60 20 120 70 180 36 S290 30 320 44" stroke="#5eead4" strokeWidth="10" fill="none" opacity=".25" />
      <path d="M0 62 C70 34 130 82 200 48 S300 44 320 56" stroke="#a78bfa" strokeWidth="6" fill="none" opacity=".25" />
      {Array.from({ length: 34 }, (_, i) => <circle key={i} cx={(i * 97 + 31) % 320} cy={((i * 61) % 83) + 4} r={i % 4 ? 0.7 : 1.3} fill="#fff" opacity=".75" />)}
      <path d="M0 120 Q60 92 120 116 T240 108 T320 112 V160 H0 Z" fill="#cfe3f5" />
      <path d="M0 138 Q80 118 170 136 T320 130 V160 H0 Z" fill="#eef6fd" />
      <path d="M230 112 l12 -30 l12 30 Z M236 98 h12" fill="#1e5245" />
      <path d="M262 116 l9 -22 l9 22 Z" fill="#1e5245" />
    </svg>
  ) : (
    <svg className="event-scene" viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="ls" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3b0a14" /><stop offset="1" stopColor="#7a1a22" /></linearGradient>
      </defs>
      <rect width="320" height="160" fill="url(#ls)" />
      <circle cx="120" cy="34" r="18" fill="#f6d27a" opacity=".5" />
      {[[150, 30], [200, 50], [250, 22], [296, 56]].map(([x, y]) => (
        <g key={x}>
          <path d={`M${x} 0 V${y}`} stroke="#c9a24a" strokeWidth="1" />
          <ellipse cx={x} cy={y + 14} rx="12" ry="15" fill="#e63946" />
          <rect x={x - 6} y={y - 1} width="12" height="3" fill="#f2b134" />
          <rect x={x - 6} y={y + 28} width="12" height="3" fill="#f2b134" />
        </g>
      ))}
      <path d="M0 130 Q40 112 90 124 T200 118 T320 126 V160 H0 Z" fill="#2a070d" />
      <g transform="translate(230 0)">
        <path d="M40 126 q10 -30 30 -40 M60 100 q10 -6 18 -2 M52 112 q-8 -8 -16 -6" stroke="#5a3a22" strokeWidth="2.5" fill="none" />
        {[[70, 86], [78, 98], [58, 104], [46, 108], [66, 96]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="4" fill="#f9a8c4" />)}
      </g>
    </svg>
  );
}
