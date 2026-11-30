'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api, cacheKeys, type BoardKind, type Leaderboard, type LeaderboardEntry, type Period } from '@/lib/api';
import { useCached } from '@/lib/cache';
import { useI18n } from '@/lib/i18n';
import { levelInfo, rankTitle, useProgress } from '@/lib/progress';
import { PLAYABLE, gameName } from '@/lib/games';
import { RankMedal } from '@/components/RankMedal';
import { useSettings } from '@/lib/settings';

const PERIODS: Period[] = ['all', 'month', 'week', 'day'];
const BOARDS: BoardKind[] = ['score', 'level', 'streak'];
const PERIOD_MS: Record<Period, number> = { all: Infinity, month: 30 * 86_400_000, week: 7 * 86_400_000, day: 86_400_000 };

export default function LeaderboardPage() {
  return <Suspense><LeaderboardInner /></Suspense>;
}

function LeaderboardInner() {
  const { t } = useI18n();
  const params = useSearchParams();
  const { progress } = useProgress();
  const [where, setWhere] = useState<'online' | 'device'>('online');
  const [board, setBoard] = useState<BoardKind>('score');
  const [game, setGame] = useState('');
  const [period, setPeriod] = useState<Period>('all');
  const [friends, setFriends] = useState(false);

  useEffect(() => {
    if (params.get('friends') === '1') setFriends(true);
    const b = params.get('board') as BoardKind | null;
    if (b && BOARDS.includes(b)) setBoard(b);
  }, [params]);

  const scoreBoard = board === 'score';

  return (
    <div className="container lb-page">
      <div className="game-top">
        <h1>{t('lb.title')}</h1>
        <span className="spacer" />
        <div className="segmented">
          <button className={where === 'online' ? 'on' : ''} onClick={() => setWhere('online')}>{t('lb.online')}</button>
          <button className={where === 'device' ? 'on' : ''} onClick={() => setWhere('device')}>{t('lb.device')}</button>
        </div>
      </div>

      <div className="card lb-filters">
        {where === 'online' && (
          <div className="tabs">
            {BOARDS.map((b) => (
              <button key={b} className={`tab ${board === b ? 'active' : ''}`} onClick={() => setBoard(b)}>{t(`lb.board.${b}`)}</button>
            ))}
          </div>
        )}
        <div className="lb-filter-row">
          {(scoreBoard || where === 'device') && (
            <select value={game} onChange={(e) => setGame(e.target.value)} aria-label={t('lb.game')}>
              <option value="">{t('lb.overall')}</option>
              {PLAYABLE.map((g) => (
                <option key={g.slug} value={g.slug}>{g.icon} {t(gameName(g.slug))}</option>
              ))}
            </select>
          )}
          {(scoreBoard || where === 'device') && (
            <div className="segmented">
              {PERIODS.map((p) => (
                <button key={p} className={period === p ? 'on' : ''} onClick={() => setPeriod(p)}>{t(`lb.${p}`)}</button>
              ))}
            </div>
          )}
          {where === 'online' && (
            <div className="segmented">
              <button className={!friends ? 'on' : ''} onClick={() => setFriends(false)}>{t('lb.everyone')}</button>
              <button className={friends ? 'on' : ''} onClick={() => setFriends(true)}>{t('lb.friends')}</button>
            </div>
          )}
        </div>
        {!scoreBoard && where === 'online' && <p className="muted small" style={{ margin: 0 }}>{t(`lb.boardHint.${board}`)}</p>}
      </div>

      {where === 'online' ? (
        <OnlineBoard board={board} game={game} period={period} friends={friends} />
      ) : (
        <DeviceBoard game={game} period={period} />
      )}
      {where === 'online' && friends && !progress.username && (
        <p className="small muted">{t('lb.friendsNeed')} <Link href="/settings">{t('nav.settings')}</Link></p>
      )}
    </div>
  );
}

function OnlineBoard({ board, game, period, friends }: { board: BoardKind; game: string; period: Period; friends: boolean }) {
  const { t, lang } = useI18n();
  const { progress, ready } = useProgress();
  const { settings } = useSettings();
  const q = {
    board,
    game: board === 'score' ? game || undefined : undefined,
    period: board === 'score' ? period : undefined,
    friends: friends || undefined,
    playerId: progress.playerId,
    limit: 50,
  };
  const lb = useCached<Leaderboard>(ready ? cacheKeys.leaderboard(q) : null, 15_000, () => api.leaderboard(q));
  const data = lb.data ?? null;

  const fmt = (e: LeaderboardEntry) => {
    if (board === 'level') {
      const l = levelInfo(e.points).level;
      return <><b>{t('lb.levelN', { n: l })}</b> <span className="muted small">{rankTitle(l, lang)}</span></>;
    }
    if (board === 'streak') return <b>{t('lb.days', { n: e.points })}</b>;
    return <b>{e.points.toLocaleString(lang)}</b>;
  };

  if (!data && lb.error) return <div className="card"><p className="muted">{t('lb.offline')}</p></div>;
  if (!data) return <div className="card"><p className="muted">{t('common.loading')}</p></div>;
  if (data.entries.length === 0) return <div className="card"><p className="muted">{t(friends ? 'lb.friendsEmpty' : 'lb.empty')}</p></div>;

  const top = data.entries.slice(0, 3);
  return (
    <>
      <div className="podium">
        {[1, 0, 2].map((i) => top[i] && (
          <div key={i} className={`podium-step p${i + 1} ${top[i].isMe ? 'me' : ''}`}>
            <PodiumMedal place={i + 1} />
            <b className="podium-name">{top[i].nickname}</b>
            {top[i].username && <span className="muted small">@{top[i].username}</span>}
            <span className="podium-val">{fmt(top[i])}</span>
            <div className="podium-block">{i + 1}</div>
          </div>
        ))}
      </div>
      {(data.entries.length > 3 || (data.me && !data.entries.some((e) => e.isMe))) && <div className="card">
        <table className="lb-table">
          <thead><tr><th>{t('lb.rank')}</th><th>{t('lb.player')}</th><th style={{ textAlign: 'right' }}>{t(`lb.col.${board}`)}</th></tr></thead>
          <tbody>
            {data.entries.slice(3).map((e) => <Line key={`${e.rank}-${e.nickname}`} e={e} value={fmt(e)} />)}
            {data.me && !data.entries.some((e) => e.isMe) && (
              <>
                <tr className="gap"><td colSpan={3}>⋯</td></tr>
                <Line e={data.me} value={fmt(data.me)} />
              </>
            )}
          </tbody>
        </table>
        {!settings.onlineScores && <p className="small muted">{t('lb.offlineMode')}</p>}
        {settings.onlineScores && !progress.nickname && <p className="small muted">{t('result.noNick')}</p>}
      </div>}
    </>
  );
}

function Line({ e, value }: { e: LeaderboardEntry; value: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <tr className={e.isMe ? 'me' : ''}>
      <td className="num">{e.rank}</td>
      <td>
        {e.nickname} {e.username && <span className="muted small">@{e.username}</span>} {e.isMe && <span className="chip">{t('lb.you')}</span>}
      </td>
      <td className="num">{value}</td>
    </tr>
  );
}

/** Small medal for the top three (gold, silver, bronze). */
function PodiumMedal({ place }: { place: number }) {
  const tier = place === 1 ? 'gold' : place === 2 ? 'silver' : 'bronze';
  return <RankMedal tier={tier} level={place} size={place === 1 ? 64 : 52} />;
}

function DeviceBoard({ game, period }: { game: string; period: Period }) {
  const { t, lang } = useI18n();
  const { progress } = useProgress();
  const runs = useMemo(() => {
    const since = Date.now() - PERIOD_MS[period];
    return (progress.history ?? [])
      .filter((h) => h.t >= since && (!game || h.s === game))
      .sort((a, b) => b.p - a.p)
      .slice(0, 30);
  }, [progress.history, game, period]);

  const info = levelInfo(progress.xp);
  return (
    <div className="card">
      <div className="device-head">
        <RankMedal tier={info.tier} level={info.level} size={48} />
        <div>
          <b>{progress.nickname ?? t('lb.thisDevice')}</b>
          <span className="muted small">{t('lb.deviceHint')}</span>
        </div>
      </div>
      {runs.length === 0 ? <p className="muted">{t('lb.deviceEmpty')}</p> : (
        <table className="lb-table">
          <thead><tr><th>#</th><th>{t('lb.game')}</th><th>{t('lb.when')}</th><th style={{ textAlign: 'right' }}>{t('lb.points')}</th></tr></thead>
          <tbody>
            {runs.map((r, i) => (
              <tr key={`${r.t}-${i}`}>
                <td className="num">{i + 1}</td>
                <td>{t(gameName(r.s))}</td>
                <td className="muted small">{new Date(r.t).toLocaleDateString(lang, { day: 'numeric', month: 'short' })}</td>
                <td className="num"><b>{r.p.toLocaleString(lang)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
