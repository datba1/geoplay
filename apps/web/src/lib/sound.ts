/**
 * Small synthesized sound effects (Web Audio): no audio files to download.
 * Respects the Sound setting and volume, and gives a light vibration on phones.
 */
import { readSettings } from './settings';

export type Sfx = 'right' | 'wrong' | 'stamp' | 'badge' | 'chest' | 'click' | 'levelup';

let ctx: AudioContext | null = null;

function audio() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** One note: frequency glide, envelope and wave shape. */
function tone(ac: AudioContext, at: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine') {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, at);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(ac.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** A short burst of filtered noise, for the thud of a rubber stamp. */
function thud(ac: AudioContext, at: number, vol: number) {
  const len = Math.floor(ac.sampleRate * 0.12);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const g = ac.createGain();
  g.gain.value = vol;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(at);
}

export function play(sfx: Sfx) {
  const s = readSettings();
  if (!s.sound || s.volume <= 0) return;
  const ac = audio();
  if (!ac) return;
  const v = 0.25 * s.volume;
  const t = ac.currentTime + 0.01;
  switch (sfx) {
    case 'right':
      tone(ac, t, 660, 660, 0.12, v, 'triangle');
      tone(ac, t + 0.09, 990, 990, 0.18, v, 'triangle');
      break;
    case 'wrong':
      tone(ac, t, 220, 150, 0.28, v * 0.8, 'sawtooth');
      break;
    case 'stamp':
      thud(ac, t, v * 3);
      tone(ac, t, 120, 70, 0.15, v, 'sine');
      break;
    case 'badge':
      [523, 659, 784, 1047].forEach((f, i) => tone(ac, t + i * 0.08, f, f, 0.25, v * 0.8, 'triangle'));
      break;
    case 'chest':
      thud(ac, t, v * 2);
      [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(ac, t + 0.1 + i * 0.06, f, f, 0.3, v * 0.7, 'sine'));
      break;
    case 'levelup':
      [440, 554, 659, 880].forEach((f, i) => tone(ac, t + i * 0.1, f, f * 1.01, 0.35, v * 0.8, 'square'));
      break;
    default:
      tone(ac, t, 880, 880, 0.05, v * 0.5, 'sine');
  }
  if (sfx === 'wrong' || sfx === 'stamp' || sfx === 'chest') navigator.vibrate?.(sfx === 'wrong' ? 60 : 30);
}
