'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface Settings {
  /** Turns off animations, blur and confetti for older devices. */
  reduceEffects: boolean;
  sound: boolean;
  /** 0..1 */
  volume: number;
  /** When false, scores stay on this device (offline leaderboard only). */
  onlineScores: boolean;
  /** ISO alpha-2 of the player's own country; passports compare against it. */
  homeCountry: string | null;
}

const KEY = 'geoplay.settings.v1';
const DEFAULTS: Settings = { reduceEffects: false, sound: true, volume: 0.6, onlineScores: true, homeCountry: null };

/** Read settings outside React (sound effects, progress submission). */
export function readSettings(): Settings {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

/** A best guess at the player's country from the browser's language/region. */
export function guessCountry(): string | null {
  if (typeof navigator === 'undefined') return null;
  for (const l of navigator.languages ?? [navigator.language]) {
    const region = l.split('-')[1];
    if (region && region.length === 2) return region.toUpperCase();
    if (l.startsWith('vi')) return 'VN';
  }
  return null;
}

interface Ctx { settings: Settings; update: (patch: Partial<Settings>) => void }
const SettingsCtx = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);

  useEffect(() => setSettings(readSettings()), []);
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-effects', settings.reduceEffects);
  }, [settings.reduceEffects]);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const value = useMemo(() => ({ settings, update }), [settings, update]);
  return <SettingsCtx.Provider value={value}>{children}</SettingsCtx.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsCtx);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
