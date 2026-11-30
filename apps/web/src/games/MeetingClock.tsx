'use client';

import { useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { addGameText } from '@/lib/gameText';
import { flagUrl } from '@/lib/geo';
import { mulberry32, shuffle } from '@/lib/rng';
import { GameShell, type GameContext } from '@/components/GameShell';

addGameText({
  en: {
    'mc.rules.1': 'Drag the slider (or use the arrow keys) to choose the meeting time. Each city shows its local time and date.',
    'mc.rules.2': 'Everyone must be inside working hours, 9:00 to 17:00 local time, Monday to Friday. Press Book to lock it in.',
    'mc.rules.3': '8 meetings. Easy has two cities, Hard has four and odd offsets such as Kathmandu (+5:45). The date changes, so summer time matters.',
    'mc.q': 'Find a time for everyone · {date}', 'mc.book': 'Book the meeting', 'mc.work': 'Working', 'mc.off': 'Off work',
    'mc.weekend': 'Weekend', 'mc.right': 'Everyone can join!', 'mc.wrong': '{n} of {total} can join.',
    'mc.window': 'Times that work for everyone are marked in green.', 'mc.round': 'Meeting', 'mc.yourTime': 'Your pick in UTC: {t}',
    'mc.utc': 'UTC',
  },
  vi: {
    'mc.rules.1': 'Kéo thanh trượt (hoặc dùng phím mũi tên) để chọn giờ họp. Mỗi thành phố hiện giờ và ngày địa phương.',
    'mc.rules.2': 'Mọi người phải đang trong giờ làm việc, 9:00 đến 17:00 giờ địa phương, thứ Hai đến thứ Sáu. Bấm Đặt lịch để chốt.',
    'mc.rules.3': '8 cuộc họp. Mức Dễ có hai thành phố, mức Khó có bốn và múi giờ lệch như Kathmandu (+5:45). Ngày thay đổi nên giờ mùa hè rất quan trọng.',
    'mc.q': 'Tìm giờ họp cho mọi người · {date}', 'mc.book': 'Đặt lịch', 'mc.work': 'Giờ làm', 'mc.off': 'Ngoài giờ',
    'mc.weekend': 'Cuối tuần', 'mc.right': 'Mọi người đều tham gia được!', 'mc.wrong': '{n} / {total} người tham gia được.',
    'mc.window': 'Những giờ hợp với tất cả được tô xanh.', 'mc.round': 'Cuộc họp', 'mc.yourTime': 'Giờ bạn chọn theo UTC: {t}',
    'mc.utc': 'UTC',
  },
});

export interface City { name: string; vi?: string; zone: string; a2: string; odd?: boolean }

export const CITIES: City[] = [
  { name: 'Hanoi', vi: 'Hà Nội', zone: 'Asia/Ho_Chi_Minh', a2: 'VN' },
  { name: 'Tokyo', zone: 'Asia/Tokyo', a2: 'JP' },
  { name: 'Seoul', zone: 'Asia/Seoul', a2: 'KR' },
  { name: 'Beijing', vi: 'Bắc Kinh', zone: 'Asia/Shanghai', a2: 'CN' },
  { name: 'Singapore', zone: 'Asia/Singapore', a2: 'SG' },
  { name: 'Bangkok', vi: 'Băng Cốc', zone: 'Asia/Bangkok', a2: 'TH' },
  { name: 'Jakarta', zone: 'Asia/Jakarta', a2: 'ID' },
  { name: 'Manila', zone: 'Asia/Manila', a2: 'PH' },
  { name: 'Sydney', zone: 'Australia/Sydney', a2: 'AU' },
  { name: 'Auckland', zone: 'Pacific/Auckland', a2: 'NZ' },
  { name: 'Dubai', zone: 'Asia/Dubai', a2: 'AE' },
  { name: 'Moscow', vi: 'Mát-xcơ-va', zone: 'Europe/Moscow', a2: 'RU' },
  { name: 'Istanbul', zone: 'Europe/Istanbul', a2: 'TR' },
  { name: 'Cairo', zone: 'Africa/Cairo', a2: 'EG' },
  { name: 'Nairobi', zone: 'Africa/Nairobi', a2: 'KE' },
  { name: 'Lagos', zone: 'Africa/Lagos', a2: 'NG' },
  { name: 'Johannesburg', zone: 'Africa/Johannesburg', a2: 'ZA' },
  { name: 'London', vi: 'Luân Đôn', zone: 'Europe/London', a2: 'GB' },
  { name: 'Paris', zone: 'Europe/Paris', a2: 'FR' },
  { name: 'Berlin', zone: 'Europe/Berlin', a2: 'DE' },
  { name: 'Madrid', zone: 'Europe/Madrid', a2: 'ES' },
  { name: 'Reykjavík', zone: 'Atlantic/Reykjavik', a2: 'IS' },
  { name: 'New York', zone: 'America/New_York', a2: 'US' },
  { name: 'Toronto', zone: 'America/Toronto', a2: 'CA' },
  { name: 'Chicago', zone: 'America/Chicago', a2: 'US' },
  { name: 'Los Angeles', zone: 'America/Los_Angeles', a2: 'US' },
  { name: 'Mexico City', zone: 'America/Mexico_City', a2: 'MX' },
  { name: 'São Paulo', zone: 'America/Sao_Paulo', a2: 'BR' },
  { name: 'Buenos Aires', zone: 'America/Argentina/Buenos_Aires', a2: 'AR' },
  { name: 'Bogotá', zone: 'America/Bogota', a2: 'CO' },
  { name: 'Honolulu', zone: 'Pacific/Honolulu', a2: 'US' },
  // Off-the-hour offsets (Hard)
  { name: 'New Delhi', zone: 'Asia/Kolkata', a2: 'IN', odd: true },
  { name: 'Kathmandu', zone: 'Asia/Kathmandu', a2: 'NP', odd: true },
  { name: 'Tehran', zone: 'Asia/Tehran', a2: 'IR', odd: true },
  { name: 'Kabul', zone: 'Asia/Kabul', a2: 'AF', odd: true },
  { name: 'Yangon', zone: 'Asia/Yangon', a2: 'MM', odd: true },
  { name: 'Adelaide', zone: 'Australia/Adelaide', a2: 'AU', odd: true },
  { name: 'St. John’s', zone: 'America/St_Johns', a2: 'CA', odd: true },
  { name: 'Chatham Islands', zone: 'Pacific/Chatham', a2: 'NZ', odd: true },
  { name: 'Kiritimati', zone: 'Pacific/Kiritimati', a2: 'KI', odd: true },
];

const ROUNDS = 8;
const STEP = 15; // minutes
const DAY_START = 9 * 60;
const DAY_END = 17 * 60;

/** Local wall-clock parts of a UTC instant in a zone. */
const fmtCache = new Map<string, Intl.DateTimeFormat>();
export function local(zone: string, at: Date) {
  let f = fmtCache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', weekday: 'short', day: 'numeric', month: 'numeric', timeZoneName: 'shortOffset' });
    fmtCache.set(zone, f);
  }
  const parts = Object.fromEntries(f.formatToParts(at).map((p) => [p.type, p.value]));
  const h = Number(parts.hour) % 24;
  const m = Number(parts.minute);
  return { min: h * 60 + m, weekday: parts.weekday as string, day: Number(parts.day), month: Number(parts.month), offset: (parts.timeZoneName as string).replace('GMT', 'UTC') };
}
const isWorking = (zone: string, at: Date) => {
  const l = local(zone, at);
  return l.weekday !== 'Sat' && l.weekday !== 'Sun' && l.min >= DAY_START && l.min + STEP <= DAY_END;
};

interface Round { date: string; cities: City[]; ok: boolean[] }

/** Meeting slots: one UTC day (00:00–23:45) of the round's date. */
const slotTime = (date: string, slot: number) => new Date(Date.parse(`${date}T00:00:00Z`) + slot * STEP * 60_000);
const SLOTS = (24 * 60) / STEP;

export function MeetingClock({ ctx }: { ctx: GameContext }) {
  const { t, lang } = useI18n();
  const COUNT = ctx.pick(2, 3, 4);
  const [idx, setIdx] = useState(0);
  const [slot, setSlot] = useState(48); // 12:00 UTC
  const [booked, setBooked] = useState(false);
  const [score, setScore] = useState(0);
  const [stamps, setStamps] = useState<string[]>([]);
  const [perfect, setPerfect] = useState(0);

  const rounds = useMemo<Round[]>(() => {
    const rand = mulberry32(ctx.seed);
    const year = new Date().getUTCFullYear();
    const pool = CITIES.filter((c) => ctx.difficulty === 'hard' || !c.odd);
    const out: Round[] = [];
    let guard = 0;
    while (out.length < ROUNDS && guard++ < 4000) {
      // A weekday somewhere in the year, so summer time is sometimes on, sometimes off.
      const d = new Date(Date.UTC(year, 0, 1 + Math.floor(rand() * 365)));
      const dow = d.getUTCDay();
      if (dow === 0 || dow === 6 || dow === 1 || dow === 5) continue; // Tue–Thu: no weekend across the date line
      const date = d.toISOString().slice(0, 10);
      let cities = shuffle(pool, rand).slice(0, COUNT);
      if (ctx.difficulty === 'hard' && !cities.some((c) => c.odd)) cities = [...cities.slice(0, COUNT - 1), pool.filter((c) => c.odd)[Math.floor(rand() * pool.filter((c) => c.odd).length)]];
      if (new Set(cities.map((c) => c.zone)).size < cities.length) continue;
      const ok = Array.from({ length: SLOTS }, (_, s) => cities.every((c) => isWorking(c.zone, slotTime(date, s))));
      const good = ok.filter(Boolean).length;
      // Needs a real but not trivial window: at least 30 minutes, and not most of the day.
      if (good < 2 || good > (ctx.difficulty === 'easy' ? 28 : 16)) continue;
      out.push({ date, cities, ok });
    }
    return out;
  }, [ctx.seed, ctx.difficulty, COUNT]);

  const r = rounds[idx];
  if (!r) return <div className="card muted">{t('common.loading')}</div>;

  const at = slotTime(r.date, slot);
  const states = r.cities.map((c) => ({ c, l: local(c.zone, at), on: isWorking(c.zone, at) }));
  const inside = states.filter((s) => s.on).length;
  const per = Math.round(1000 / ROUNDS);

  const book = () => {
    if (booked) return;
    setBooked(true);
    const all = inside === r.cities.length;
    ctx.hit(all);
    // Full marks only when everyone can join; partial credit is capped.
    const pts = all ? per : Math.round(per * 0.5 * (inside / r.cities.length));
    setScore((s) => s + pts);
    if (all) {
      setStamps((s) => [...s, ...r.cities.map((c) => c.a2)]);
      setPerfect((n) => n + 1);
    }
  };
  const next = () => {
    if (idx + 1 >= rounds.length) {
      ctx.finish(
        { points: Math.min(1000, score), stamps, meta: { rounds: rounds.length, perfect }, flags: perfect === rounds.length ? { 'mc-perfect': true } : undefined },
        { score: String(Math.min(1000, score)), subtitle: `${perfect} / ${rounds.length}` },
      );
      return;
    }
    setIdx((i) => i + 1);
    setSlot(48);
    setBooked(false);
  };

  const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const dateLabel = new Date(`${r.date}T12:00:00Z`).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const wd = (l: ReturnType<typeof local>) =>
    new Date(Date.UTC(2024, l.month - 1, l.day)).toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

  return (
    <div className="game-layout" style={{ gridTemplateColumns: 'minmax(0,1fr) 240px' }}>
      <div className="card mc-card">
        <h2 className="mc-q">{t('mc.q', { date: dateLabel })}</h2>

        <div className="mc-cities">
          {states.map(({ c, l, on }) => {
            const weekend = l.weekday === 'Sat' || l.weekday === 'Sun';
            return (
              <div key={c.zone} className={`mc-city ${on ? 'on' : 'off'}`}>
                <img src={flagUrl(c.a2)} alt="" width={28} />
                <div className="mc-name">
                  <b>{lang === 'vi' && c.vi ? c.vi : c.name}</b>
                  <span className="muted small">{l.offset}</span>
                </div>
                <ClockFace min={l.min} on={on} />
                <div className="mc-time">
                  <b>{hhmm(l.min)}</b>
                  <span className="small">{wd(l)}</span>
                  <span className={`chip ${on ? 'chip-on' : ''}`}>{weekend ? t('mc.weekend') : on ? t('mc.work') : t('mc.off')}</span>
                </div>
                <DayBar date={r.date} zone={c.zone} slot={slot} />
              </div>
            );
          })}
        </div>

        <div className="mc-slider">
          <div className="mc-track">
            {booked && r.ok.map((ok, s) => ok && <i key={s} style={{ left: `${(s / SLOTS) * 100}%`, width: `${100 / SLOTS}%` }} />)}
          </div>
          <input
            type="range" min={0} max={SLOTS - 1} step={1} value={slot} disabled={booked}
            aria-label={t('mc.yourTime', { t: hhmm(slot * STEP) })}
            onChange={(e) => setSlot(Number(e.target.value))}
          />
          <div className="mc-ticks">{[0, 6, 12, 18, 24].map((h) => <span key={h}>{String(h % 24).padStart(2, '0')}:00</span>)}</div>
          <p className="muted small" style={{ textAlign: 'center' }}>{t('mc.yourTime', { t: `${hhmm(slot * STEP)} ${t('mc.utc')}` })}</p>
        </div>

        <div className="row" style={{ justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          {!booked ? (
            <button className="btn btn-primary" onClick={book}>{t('mc.book')}</button>
          ) : (
            <>
              <b className={inside === r.cities.length ? 'pill-good' : 'pill-bad'}>
                {inside === r.cities.length ? t('mc.right') : t('mc.wrong', { n: inside, total: r.cities.length })}
              </b>
              <span className="muted small">{t('mc.window')}</span>
              <button className="btn btn-primary btn-sm" onClick={next}>{t('common.next')} →</button>
            </>
          )}
        </div>
      </div>
      <aside className="side">
        <div className="row">
          <div className="stat-box" style={{ flex: 1 }}><small>{t('mc.round')}</small><b>{idx + 1} / {rounds.length}</b></div>
          <div className="stat-box" style={{ flex: 1 }}><small>{t('common.score')}</small><b>{Math.min(1000, score)}</b></div>
        </div>
      </aside>
    </div>
  );
}

/** Analogue clock; the face lights up during working hours. */
function ClockFace({ min, on }: { min: number; on: boolean }) {
  const h = ((min / 60) % 12) * 30;
  const m = (min % 60) * 6;
  const night = min < 6 * 60 || min >= 20 * 60;
  return (
    <svg viewBox="0 0 40 40" className={`mc-clock ${on ? 'on' : ''} ${night ? 'night' : ''}`} aria-hidden>
      <circle cx="20" cy="20" r="18" />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <line key={i} x1={20 + 14 * Math.sin(a)} y1={20 - 14 * Math.cos(a)} x2={20 + 16 * Math.sin(a)} y2={20 - 16 * Math.cos(a)} />;
      })}
      <line x1="20" y1="20" x2={20 + 9 * Math.sin((h * Math.PI) / 180)} y2={20 - 9 * Math.cos((h * Math.PI) / 180)} className="hand h" />
      <line x1="20" y1="20" x2={20 + 13 * Math.sin((m * Math.PI) / 180)} y2={20 - 13 * Math.cos((m * Math.PI) / 180)} className="hand" />
    </svg>
  );
}

/** The city's working hours drawn on the same UTC axis as the slider. */
function DayBar({ date, zone, slot }: { date: string; zone: string; slot: number }) {
  const cells = useMemo(() => Array.from({ length: SLOTS }, (_, s) => isWorking(zone, slotTime(date, s))), [date, zone]);
  return (
    <div className="mc-daybar" aria-hidden>
      {cells.map((on, s) => on && <i key={s} style={{ left: `${(s / SLOTS) * 100}%`, width: `${100 / SLOTS}%` }} />)}
      <b style={{ left: `${(slot / SLOTS) * 100}%` }} />
    </div>
  );
}

export function MeetingClockPage() {
  return (
    <GameShell slug="meeting-clock" rules={['mc.rules.1', 'mc.rules.2', 'mc.rules.3']}>
      {(ctx) => <MeetingClock key={ctx.runId} ctx={ctx} />}
    </GameShell>
  );
}
