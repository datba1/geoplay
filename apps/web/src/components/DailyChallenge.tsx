'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, cacheKeys, type DailyChallenge as Daily } from '@/lib/api';
import { TTL, useCached } from '@/lib/cache';
import { useI18n } from '@/lib/i18n';
import { useProgress } from '@/lib/progress';
import { gameMeta, gameName } from '@/lib/games';

function useCountdown(target: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  if (!target) return null;
  const ms = Math.max(0, Date.parse(target) - now);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
}

export function DailyChallenge() {
  const { t, lang } = useI18n();
  const { progress } = useProgress();
  const { data, error: fetchError } = useCached<Daily>(cacheKeys.daily(), TTL.tenMinutes, api.daily);
  const daily = data ?? null;
  const error = !daily && !!fetchError;
  const countdown = useCountdown(daily?.resetsAt ?? null);


  const done = daily && progress.daily.date === daily.date ? progress.daily.done : [];
  const dateLabel = daily ? new Date(`${daily.date}T00:00:00`).toLocaleDateString(lang) : '';

  return (
    <div className="card daily">
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <span className="eyebrow">{t('daily.eyebrow', { date: dateLabel })}</span>
        <span className="spacer" />
        <span className="chip">{t('daily.streak', { n: progress.streak.count })}</span>
        {countdown && <span className="chip">{t('daily.resets', { time: countdown })}</span>}
      </div>
      <h3>{t('daily.title')}</h3>
      {error && <p className="muted">{t('daily.offline')}</p>}
      {daily && (
        <div className="daily-games">
          {daily.games.map((g, i) => {
            const isDone = done.includes(g.slug);
            return (
              <Link
                key={g.slug}
                href={`/games/${g.slug}?seed=${g.seed}&daily=${daily.date}`}
                className={`daily-game ${isDone ? 'done' : ''}`}
              >
                <span className="num">{isDone ? '✓' : i + 1}</span>
                <span>
                  <b>{t(gameName(g.slug))}</b>
                  <span className="muted small" style={{ display: 'block' }}>
                    {gameMeta(g.slug)?.icon} {t(`game.${g.slug}.kind` as never)}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      )}
      <div className="daily-chest-row">
        <DailyChest open={!!daily && done.length >= daily.games.length} filled={done.length} total={daily?.games.length ?? 3} />
        <p className="muted small" style={{ margin: 0 }}>
          {daily && done.length >= daily.games.length ? t('daily.done') : t('daily.bonus')}
        </p>
      </div>
    </div>
  );
}

/** Wooden chest with one lock pip per daily game; it opens when all three are done. */
export function DailyChest({ open, filled, total, size = 64 }: { open: boolean; filled: number; total: number; size?: number }) {
  return (
    <svg className={`daily-chest ${open ? 'open' : ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      {open && <g className="chest-glow"><circle cx="32" cy="28" r="22" fill="#fcd34d" opacity="0.25" /></g>}
      <rect x="10" y="30" width="44" height="24" rx="3" fill="#8a5a2b" stroke="#3b2410" strokeWidth="2" />
      <path d="M10 40 H54" stroke="#3b2410" strokeWidth="1.5" />
      <rect x="18" y="30" width="5" height="24" fill="#c9a24a" opacity="0.8" />
      <rect x="41" y="30" width="5" height="24" fill="#c9a24a" opacity="0.8" />
      {open ? (
        <>
          <path d="M10 30 L14 14 H50 L54 30 Z" fill="#a06a35" stroke="#3b2410" strokeWidth="2" transform="translate(0 -6) rotate(-14 10 30)" />
          <circle cx="26" cy="27" r="3" fill="#fcd34d" stroke="#92400e" />
          <circle cx="33" cy="25" r="3.4" fill="#fde68a" stroke="#92400e" />
          <circle cx="40" cy="27.5" r="3" fill="#fcd34d" stroke="#92400e" />
        </>
      ) : (
        <path d="M10 30 Q10 16 32 16 Q54 16 54 30 Z" fill="#a06a35" stroke="#3b2410" strokeWidth="2" />
      )}
      <rect x="28" y="34" width="8" height="9" rx="1.5" fill="#e0b84a" stroke="#3b2410" strokeWidth="1.5" />
      {Array.from({ length: total }, (_, i) => (
        <circle key={i} cx={32 + (i - (total - 1) / 2) * 9} cy="60" r="2.6" fill={i < filled ? '#fcd34d' : '#3b2410'} stroke="#3b2410" />
      ))}
    </svg>
  );
}
