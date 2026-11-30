'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useI18n, LANGS } from '@/lib/i18n';
import { useProgress } from '@/lib/progress';
import { guessCountry, useSettings } from '@/lib/settings';
import { play } from '@/lib/sound';
import { ApiError, api, cleanUsername, formatSyncCode, nicknameProblem, usernameProblem, type PublicPlayer } from '@/lib/api';
import { CONTINENTS } from '@/lib/continents';
import { countryName, flagUrl } from '@/lib/geo';

export default function SettingsPage() {
  const { t } = useI18n();
  return (
    <div className="container settings">
      <div className="game-top"><h1>{t('settings.title')}</h1></div>
      <div className="settings-grid">
        <DisplaySection />
        <SoundSection />
        <ProfileSection />
        <FriendsSection />
        <SyncSection />
        <ScoresSection />
      </div>
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="set-row">
      <div>
        <b>{title}</b>
        {hint && <span className="muted small">{hint}</span>}
      </div>
      <div className="set-control">{children}</div>
    </div>
  );
}

function DisplaySection() {
  const { t, lang, setLang } = useI18n();
  const { settings, update } = useSettings();
  return (
    <section className="card set-card">
      <h2>{t('settings.display')}</h2>
      <Row title={t('settings.language')}>
        <div className="segmented">
          {LANGS.map((l) => (
            <button key={l.code} className={lang === l.code ? 'on' : ''} onClick={() => setLang(l.code)}>
              <img src={`/flags/4x3/${l.flag}.svg`} alt="" width={16} /> {l.label}
            </button>
          ))}
        </div>
      </Row>
      <Row title={t('settings.reduce')} hint={t('settings.reduceHint')}>
        <Toggle label={t('settings.reduce')} on={settings.reduceEffects} onChange={(v) => update({ reduceEffects: v })} />
      </Row>
    </section>
  );
}

function SoundSection() {
  const { t } = useI18n();
  const { settings, update } = useSettings();
  return (
    <section className="card set-card">
      <h2>{t('settings.sound')}</h2>
      <Row title={t('settings.effects')} hint={t('settings.effectsHint')}>
        <Toggle label={t('settings.effects')} on={settings.sound} onChange={(v) => update({ sound: v })} />
      </Row>
      <Row title={t('settings.volume')}>
        <input
          type="range" min={0} max={100} step={5} value={Math.round(settings.volume * 100)} disabled={!settings.sound}
          aria-label={t('settings.volume')}
          onChange={(e) => update({ volume: Number(e.target.value) / 100 })}
          onPointerUp={() => play('right')}
        />
        <span className="num small" style={{ width: 36, textAlign: 'right' }}>{Math.round(settings.volume * 100)}%</span>
      </Row>
      <Row title={t('settings.test')}>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {(['right', 'wrong', 'stamp', 'badge', 'chest'] as const).map((s) => (
            <button key={s} className="btn btn-sm" disabled={!settings.sound} onClick={() => play(s)}>{t(`settings.sfx.${s}`)}</button>
          ))}
        </div>
      </Row>
    </section>
  );
}

function ProfileSection() {
  const { t, lang } = useI18n();
  const { progress, setProfile } = useProgress();
  const { settings, update } = useSettings();
  const [name, setName] = useState('');
  const [user, setUser] = useState('');
  const [avail, setAvail] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(progress.nickname ?? '');
    setUser(progress.username ?? '');
  }, [progress.nickname, progress.username]);

  // Live availability check, debounced.
  const u = cleanUsername(user);
  const uProblem = u ? usernameProblem(u) : null;
  useEffect(() => {
    setAvail(null);
    if (!u || uProblem || u === progress.username) return;
    const id = setTimeout(() => {
      api.usernameCheck(u, progress.playerId).then((r) => setAvail(r.available), () => setAvail(null));
    }, 400);
    return () => clearTimeout(id);
  }, [u, uProblem, progress.username, progress.playerId]);

  const nProblem = nicknameProblem(name);
  const changed = name.trim() !== (progress.nickname ?? '') || (u && u !== (progress.username ?? ''));
  const canSave = !busy && changed && !nProblem && !uProblem && avail !== false;

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await setProfile({ nickname: name, username: u && u !== progress.username ? u : undefined });
      setMsg({ kind: 'ok', text: t('settings.saved') });
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof ApiError ? (e.status === 409 ? t('settings.userTaken') : e.message) : t('settings.offline') });
    }
    setBusy(false);
  };

  const countries = useMemo(
    () => CONTINENTS.flatMap((c) => c.codes).map((a2) => ({ a2, name: countryName(a2, lang) })).sort((a, b) => a.name.localeCompare(b.name, lang)),
    [lang],
  );

  return (
    <section className="card set-card">
      <h2>{t('settings.profile')}</h2>
      <label className="field">
        <span>{t('settings.displayName')}</span>
        <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder={t('settings.displayNamePh')} />
        {name && nProblem && <small className="bad">{t(`nick.${nProblem}`)}</small>}
      </label>
      <label className="field">
        <span>{t('settings.username')}</span>
        <div className="at-input">
          <i>@</i>
          <input value={user} maxLength={21} onChange={(e) => setUser(e.target.value.toLowerCase())} placeholder="your_name" autoCapitalize="none" spellCheck={false} />
        </div>
        <small className={uProblem || avail === false ? 'bad' : avail ? 'good' : 'muted'}>
          {uProblem ? t(`settings.user.${uProblem}`) : avail === false ? t('settings.userTaken') : avail ? t('settings.userFree') : t('settings.userHint')}
        </small>
      </label>
      <div className="row" style={{ gap: 10 }}>
        <button className="btn btn-primary btn-sm" disabled={!canSave} onClick={save}>{t('settings.save')}</button>
        {msg && <span className={`small ${msg.kind === 'ok' ? 'good' : 'bad'}`}>{msg.text}</span>}
      </div>

      <Row title={t('settings.home')} hint={t('settings.homeHint')}>
        <div className="row" style={{ gap: 8 }}>
          {settings.homeCountry && <img src={flagUrl(settings.homeCountry)} alt="" width={24} style={{ borderRadius: 2 }} />}
          <select value={settings.homeCountry ?? ''} onChange={(e) => update({ homeCountry: e.target.value || null })}>
            <option value="">{t('settings.homeNone')}</option>
            {countries.map((c) => <option key={c.a2} value={c.a2}>{c.name}</option>)}
          </select>
          {!settings.homeCountry && guessCountry() && (
            <button className="btn btn-sm btn-ghost" onClick={() => update({ homeCountry: guessCountry() })}>
              {t('settings.homeGuess', { name: countryName(guessCountry()!, lang) })}
            </button>
          )}
        </div>
      </Row>
    </section>
  );
}

function FriendsSection() {
  const { t } = useI18n();
  const { progress, setFlag } = useProgress();
  const [list, setList] = useState<PublicPlayer[] | null>(null);
  const [value, setValue] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!progress.nickname) return;
    api.friends(progress.playerId).then(setList, () => setList(null));
  }, [progress.playerId, progress.nickname]);

  if (!progress.nickname || !progress.username) {
    return (
      <section className="card set-card">
        <h2>{t('friends.title')}</h2>
        <p className="muted">{t('friends.needUsername')}</p>
      </section>
    );
  }

  const add = async () => {
    const u = cleanUsername(value);
    if (usernameProblem(u)) return setErr(t('friends.badName'));
    setBusy(true);
    setErr(null);
    try {
      const f = await api.addFriend(progress.playerId, u);
      setList((l) => [...(l ?? []).filter((x) => x.username !== f.username), f]);
      setValue('');
      setFlag('friend-1');
      if ((list?.length ?? 0) + 1 >= 5) setFlag('friend-5');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t('settings.offline'));
    }
    setBusy(false);
  };
  const remove = async (username: string) => {
    setList((l) => (l ?? []).filter((x) => x.username !== username));
    api.removeFriend(progress.playerId, username).catch(() => {});
  };

  return (
    <section className="card set-card">
      <h2>{t('friends.title')}</h2>
      <p className="muted small">{t('friends.hint', { me: progress.username })}</p>
      <div className="row" style={{ gap: 8 }}>
        <div className="at-input" style={{ flex: 1 }}>
          <i>@</i>
          <input value={value} onChange={(e) => setValue(e.target.value.toLowerCase())} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={t('friends.addPh')} autoCapitalize="none" spellCheck={false} />
        </div>
        <button className="btn btn-primary btn-sm" disabled={busy || !value} onClick={add}>{t('friends.add')}</button>
      </div>
      {err && <small className="bad">{err}</small>}
      {list === null ? <p className="muted small">{t('settings.offline')}</p> : list.length === 0 ? (
        <p className="muted small">{t('friends.empty')}</p>
      ) : (
        <ul className="friend-list">
          {list.map((f) => (
            <li key={f.username}>
              <span className="friend-av">{f.nickname.slice(0, 1).toUpperCase()}</span>
              <span><b>{f.nickname}</b><small className="muted">@{f.username}</small></span>
              <span className="spacer" />
              <span className="chip">🔥 {f.streak}</span>
              <button className="btn btn-sm btn-ghost" onClick={() => remove(f.username!)} aria-label={t('friends.remove')}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <Link href="/leaderboard?friends=1" className="small">{t('friends.seeBoard')}</Link>
    </section>
  );
}

function SyncSection() {
  const { t, lang } = useI18n();
  const { progress, syncNow, restore, setSyncCode } = useProgress();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [show, setShow] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof ApiError ? e.message : t('settings.offline') });
    }
    setBusy(false);
  };

  return (
    <section className="card set-card">
      <h2>{t('sync.title')}</h2>
      <p className="muted small">{t('sync.hint')}</p>
      {progress.syncCode ? (
        <>
          <div className="sync-code">
            <code>{show ? formatSyncCode(progress.syncCode) : '••••-••••-••••'}</code>
            <button className="btn btn-sm" onClick={() => setShow((v) => !v)}>{show ? t('sync.hide') : t('sync.show')}</button>
            <button className="btn btn-sm" onClick={() => { navigator.clipboard?.writeText(formatSyncCode(progress.syncCode!)); setMsg({ kind: 'ok', text: t('sync.copied') }); }}>{t('sync.copy')}</button>
          </div>
          <p className="muted small">
            {progress.syncedAt ? t('sync.savedAt', { when: new Date(progress.syncedAt).toLocaleString(lang) }) : ''} {t('sync.auto')}
          </p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-sm" disabled={busy} onClick={() => run(async () => { await syncNow(); setMsg({ kind: 'ok', text: t('sync.done') }); })}>{t('sync.now')}</button>
            <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => run(async () => { const r = await api.rotateSync(progress.playerId); setSyncCode(r.code); setShow(true); setMsg({ kind: 'ok', text: t('sync.rotated') }); })}>{t('sync.rotate')}</button>
          </div>
        </>
      ) : (
        <button className="btn btn-primary btn-sm" disabled={busy || !progress.nickname} onClick={() => run(async () => { await syncNow(); setShow(true); })}>
          {t('sync.create')}
        </button>
      )}
      {!progress.nickname && <small className="muted">{t('friends.needName')}</small>}

      <div className="divider" />
      <b className="small">{t('sync.restoreTitle')}</b>
      <div className="row" style={{ gap: 8 }}>
        <input className="code-input" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setConfirm(false); }} placeholder="XXXX-XXXX-XXXX" maxLength={14} spellCheck={false} />
        {!confirm ? (
          <button className="btn btn-sm" disabled={busy || code.replace(/[^A-Z0-9]/g, '').length !== 12} onClick={() => setConfirm(true)}>{t('sync.restore')}</button>
        ) : (
          <button className="btn btn-sm btn-danger" disabled={busy} onClick={() => run(async () => { await restore(code); setCode(''); setConfirm(false); setMsg({ kind: 'ok', text: t('sync.restored') }); })}>{t('sync.confirm')}</button>
        )}
      </div>
      {confirm && <small className="bad">{t('sync.warn')}</small>}
      {msg && <small className={msg.kind === 'ok' ? 'good' : 'bad'}>{msg.text}</small>}
    </section>
  );
}

function ScoresSection() {
  const { t } = useI18n();
  const { settings, update } = useSettings();
  return (
    <section className="card set-card">
      <h2>{t('settings.scores')}</h2>
      <Row title={t('settings.online')} hint={settings.onlineScores ? t('settings.onlineOn') : t('settings.onlineOff')}>
        <Toggle label={t('settings.online')} on={settings.onlineScores} onChange={(v) => update({ onlineScores: v })} />
      </Row>
    </section>
  );
}
