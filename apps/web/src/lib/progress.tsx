'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, cleanNickname } from './api';
import { invalidate } from './cache';
import { gameMeta, PLAYABLE, type GameCategory } from './games';
import { CONTINENTS } from './continents';
import { readSettings } from './settings';
import { eventOfGame, eventWindow, gameOpensOn, liveEvent, todayKey, tokensFor } from './events';

/* ---------------- levels ---------------- */

/** Total XP needed to *reach* a level. Level 2 = 60, 3 = 180, 4 = 360 … */
export const xpToReach = (level: number) => 30 * level * (level - 1);

export function levelInfo(xp: number) {
  let level = 1;
  while (xp >= xpToReach(level + 1)) level++;
  const base = xpToReach(level);
  const need = xpToReach(level + 1) - base;
  const tier = level >= 20 ? 'platinum' : level >= 10 ? 'gold' : level >= 5 ? 'silver' : 'bronze';
  return { level, into: xp - base, need, tier: tier as 'bronze' | 'silver' | 'gold' | 'platinum' };
}

/* ---------------- ranks ---------------- */

export const TIER_START = { bronze: 1, silver: 5, gold: 10, platinum: 20 } as const;
export const nextTier = (tier: keyof typeof TIER_START) =>
  tier === 'bronze' ? 'silver' : tier === 'silver' ? 'gold' : tier === 'gold' ? 'platinum' : null;

const RANKS: { from: number; en: string; vi: string }[] = [
  { from: 1, en: 'Trainee', vi: 'Học viên' },
  { from: 3, en: 'Scout', vi: 'Trinh sát' },
  { from: 5, en: 'Wayfinder', vi: 'Người dẫn lối' },
  { from: 7, en: 'Navigator', vi: 'Hoa tiêu' },
  { from: 10, en: 'Cartographer', vi: 'Nhà vẽ bản đồ' },
  { from: 15, en: 'Explorer', vi: 'Nhà thám hiểm' },
  { from: 20, en: 'Voyager', vi: 'Lữ khách đại dương' },
  { from: 30, en: 'Legend', vi: 'Huyền thoại' },
];
export function rankTitle(level: number, lang: 'en' | 'vi') {
  const r = [...RANKS].reverse().find((x) => level >= x.from) ?? RANKS[0];
  return r[lang];
}
export const bestStreak = (p: { streak: { count: number; best?: number } }) => Math.max(p.streak.best ?? 0, p.streak.count);

/* ---------------- state ---------------- */

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard'];
/** XP multiplier per difficulty. */
export const DIFF_XP: Record<Difficulty, number> = { easy: 0.75, normal: 1, hard: 1.5 };
/** 0–3 stars from the share of the game's maximum score. */
export const starsFor = (points: number, max: number) => {
  const r = max > 0 ? points / max : 0;
  return r >= 0.85 ? 3 : r >= 0.6 ? 2 : r >= 0.35 ? 1 : 0;
};
export interface GameStats { plays: number; best: number; stars?: Partial<Record<Difficulty, number>> }
/** Best star count over all difficulties. */
export const bestStars = (g?: GameStats) => Math.max(0, ...Object.values(g?.stars ?? {}).map((n) => n ?? 0));

export interface Progress {
  version: 1;
  playerId: string;
  nickname: string | null;
  nicknameAsked: boolean;
  xp: number;
  stamps: string[];
  /** Per-country entry log: how many times stamped, first date (YYYY-MM-DD) and the game that gave it. */
  stampLog?: Record<string, { n: number; first: string; game: string }>;
  badges: string[];
  games: Record<string, GameStats>;
  daily: { date: string | null; done: string[] };
  streak: { count: number; last: string | null; best?: number };
  flags: Record<string, boolean>;
  /** Fact card ids the player has flipped. */
  cards: number[];
  /** Unique handle (friends find you by it). */
  username?: string | null;
  /** Recent finished games on this device, newest last (for the "this device" board). */
  history?: { s: string; p: number; t: number }[];
  /** Per event occurrence ("winter-2026"): tokens, items bought and event games played. */
  events?: Record<string, { tokens: number; items: string[]; plays: number }>;
  /** Daily chests opened. */
  chests?: number;
  /** Set once progress was saved online with a sync code. */
  syncCode?: string | null;
  syncedAt?: string | null;
}

const STORAGE_KEY = 'geoplay.progress.v1';
/** Bonus for finishing all of today's daily games. */
export const DAILY_CHEST_XP = 75;

const uuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

const fresh = (): Progress => ({
  version: 1,
  playerId: uuid(),
  nickname: null,
  nicknameAsked: false,
  xp: 0,
  stamps: [],
  badges: [],
  games: {},
  daily: { date: null, done: [] },
  streak: { count: 0, last: null },
  flags: {},
  cards: [],
});

/* ---------------- badges ---------------- */

export interface BadgeDef {
  id: string;
  icon: string;
  name: { en: string; vi: string };
  desc: { en: string; vi: string };
  test: (p: Progress) => boolean;
  /** Glyph drawn on the medal (defaults to the id) and its metal. */
  glyph?: string;
  metal?: 'bronze' | 'silver' | 'gold';
}

const totalPlays = (p: Progress) => Object.values(p.games).reduce((s, g) => s + g.plays, 0);

export const BADGES: BadgeDef[] = [
  { id: 'departure', icon: '🛫', name: { en: 'Departure', vi: 'Khởi hành' }, desc: { en: 'Finish your first game', vi: 'Hoàn thành trò chơi đầu tiên' }, test: (p) => totalPlays(p) >= 1 },
  { id: 'explorer', icon: '🧭', name: { en: 'Explorer', vi: 'Nhà thám hiểm' }, desc: { en: 'Play True Size, Flag Fault and Border Sketch', vi: 'Chơi Đúng Kích Thước, Lỗi Quốc Kỳ và Phác Biên Giới' }, test: (p) => ['true-size', 'flag-fault', 'border-sketch'].every((s) => (p.games[s]?.plays ?? 0) > 0) },
  { id: 'stamps-10', icon: '📮', name: { en: 'Postcard', vi: 'Bưu thiếp' }, desc: { en: 'Collect 10 stamps', vi: 'Sưu tầm 10 con dấu' }, test: (p) => p.stamps.length >= 10 },
  { id: 'stamps-30', icon: '🗺️', name: { en: 'Globetrotter', vi: 'Du mục' }, desc: { en: 'Collect 30 stamps', vi: 'Sưu tầm 30 con dấu' }, test: (p) => p.stamps.length >= 30 },
  { id: 'stamps-75', icon: '🌏', name: { en: 'Cartographer', vi: 'Người vẽ bản đồ' }, desc: { en: 'Collect 75 stamps', vi: 'Sưu tầm 75 con dấu' }, test: (p) => p.stamps.length >= 75 },
  { id: 'level-5', icon: '🥈', name: { en: 'Silver wings', vi: 'Cánh bạc' }, desc: { en: 'Reach level 5', vi: 'Đạt cấp 5' }, test: (p) => levelInfo(p.xp).level >= 5 },
  { id: 'level-10', icon: '🥇', name: { en: 'Golden compass', vi: 'La bàn vàng' }, desc: { en: 'Reach level 10', vi: 'Đạt cấp 10' }, test: (p) => levelInfo(p.xp).level >= 10 },
  { id: 'daily-1', icon: '📅', name: { en: 'Daily habit', vi: 'Thói quen' }, desc: { en: 'Complete a daily set', vi: 'Hoàn thành một bộ thử thách ngày' }, test: (p) => p.streak.count >= 1 },
  { id: 'streak-3', icon: '🔥', name: { en: 'On fire', vi: 'Bùng cháy' }, desc: { en: '3-day streak', vi: 'Chuỗi 3 ngày' }, test: (p) => p.streak.count >= 3 },
  { id: 'streak-7', icon: '☄️', name: { en: 'Unstoppable', vi: 'Không thể cản' }, desc: { en: '7-day streak', vi: 'Chuỗi 7 ngày' }, test: (p) => p.streak.count >= 7 },
  { id: 'ts-3star', icon: '⭐', name: { en: 'Tetris master', vi: 'Bậc thầy xếp hình' }, desc: { en: 'Get 3 stars in True Size', vi: 'Đạt 3 sao trong Kích Thước Thật' }, test: (p) => !!p.flags['ts-3star'] },
  { id: 'ff-perfect', icon: '🦅', name: { en: 'Eagle eye', vi: 'Mắt đại bàng' }, desc: { en: 'Find all 8 faults in a Flag Fault run', vi: 'Tìm đủ 8 lỗi trong một lượt Cờ Sai' }, test: (p) => !!p.flags['ff-perfect'] },
  { id: 'bs-80', icon: '✍️', name: { en: 'Steady hand', vi: 'Tay vững' }, desc: { en: 'Draw a country with 80% match', vi: 'Vẽ một nước giống 80%' }, test: (p) => !!p.flags['bs-80'] },
  { id: 'combo-8', icon: '⚡', name: { en: 'Chain reaction', vi: 'Phản ứng dây chuyền' }, desc: { en: 'Reach a ×8 combo', vi: 'Đạt chuỗi ×8' }, test: (p) => !!p.flags['combo-8'] },
  { id: 'hard-3star', icon: '👑', name: { en: 'Hard as nails', vi: 'Cứng cựa' }, desc: { en: 'Get 3 stars on Hard', vi: 'Đạt 3 sao ở mức Khó' }, test: (p) => Object.values(p.games).some((g) => (g.stars?.hard ?? 0) >= 3) },
];


/* ----- round 4: badge families (up to ~65) ----- */

const B = (
  id: string, icon: string, metal: BadgeDef['metal'], glyph: string,
  en: string, vi: string, dEn: string, dVi: string, test: (p: Progress) => boolean,
): BadgeDef => ({ id, icon, metal, glyph, name: { en, vi }, desc: { en: dEn, vi: dVi }, test });

const starTotal = (p: Progress) => Object.values(p.games).reduce((s, g) => s + bestStars(g), 0);
const entries = (p: Progress, a2: string) => p.stampLog?.[a2]?.n ?? (p.stamps.includes(a2) ? 1 : 0);
const playedAll = (p: Progress, cat?: GameCategory) =>
  PLAYABLE.filter((g) => !cat || g.category === cat).every((g) => (p.games[g.slug]?.plays ?? 0) > 0);
const eventsOf = (p: Progress, id: string) => Object.entries(p.events ?? {}).filter(([k]) => k.startsWith(`${id}-`)).map(([, v]) => v);
const CONT_VI: Record<string, string> = { asia: 'châu Á', europe: 'châu Âu', africa: 'châu Phi', 'north-america': 'Bắc Mỹ', 'south-america': 'Nam Mỹ', oceania: 'châu Đại Dương' };
const CONT_TITLE: Record<string, [string, string]> = {
  asia: ['Silk Road', 'Con đường tơ lụa'], europe: ['Grand Tour', 'Chuyến du hành lớn'], africa: ['Savanna crossing', 'Băng qua thảo nguyên'],
  'north-america': ['Coast to coast', 'Từ bờ đến bờ'], 'south-america': ['Andes and Amazon', 'Andes và Amazon'], oceania: ['Island hopper', 'Nhảy đảo'],
};

BADGES.push(
  // passport
  B('stamps-120', '🛂', 'gold', 'stamps-75', 'Frequent flyer', 'Khách bay thường xuyên', 'Collect 120 stamps', 'Sưu tầm 120 con dấu', (p) => p.stamps.length >= 120),
  B('stamps-195', '🌐', 'gold', 'b-globe', 'Whole world', 'Cả thế giới', 'Stamp all 195 countries', 'Đóng dấu đủ 195 quốc gia', (p) => CONTINENTS.every((c) => c.codes.every((a2) => p.stamps.includes(a2)))),
  B('six-continents', '🧭', 'silver', 'b-globe', 'Six continents', 'Sáu châu lục', 'Get a stamp on every continent', 'Có dấu ở mọi châu lục', (p) => CONTINENTS.every((c) => c.codes.some((a2) => p.stamps.includes(a2)))),
  ...CONTINENTS.map((c) => B(`cont-${c.id}`, '🗺️', 'gold', 'b-map', CONT_TITLE[c.id][0], CONT_TITLE[c.id][1],
    `Stamp every country in ${c.name.en}`, `Đóng dấu mọi nước ở ${CONT_VI[c.id]}`, (p) => c.codes.every((a2) => p.stamps.includes(a2)))),
  B('gold-stamp', '🥇', 'silver', 'stamps-10', 'Regular visitor', 'Khách quen', 'Raise one country to a gold stamp (6 entries)', 'Nâng một nước lên dấu vàng (6 lần)', (p) => Object.keys(p.stampLog ?? {}).some((a2) => entries(p, a2) >= 6)),
  B('gold-stamp-10', '🏅', 'gold', 'stamps-30', 'Second home', 'Quê hương thứ hai', 'Gold stamps in 10 countries', 'Dấu vàng ở 10 nước', (p) => Object.keys(p.stampLog ?? {}).filter((a2) => entries(p, a2) >= 6).length >= 10),

  // levels
  B('level-3', '🎒', 'bronze', 'level-5', 'Packed and ready', 'Sẵn sàng lên đường', 'Reach level 3', 'Đạt cấp 3', (p) => levelInfo(p.xp).level >= 3),
  B('level-15', '🗻', 'gold', 'level-10', 'High altitude', 'Độ cao lớn', 'Reach level 15', 'Đạt cấp 15', (p) => levelInfo(p.xp).level >= 15),
  B('level-20', '💠', 'gold', 'level-10', 'Platinum pilot', 'Phi công bạch kim', 'Reach level 20', 'Đạt cấp 20', (p) => levelInfo(p.xp).level >= 20),
  B('level-30', '🌟', 'gold', 'b-star', 'Living legend', 'Huyền thoại sống', 'Reach level 30', 'Đạt cấp 30', (p) => levelInfo(p.xp).level >= 30),

  // plays
  B('plays-10', '🎟️', 'bronze', 'b-ticket', 'Day tripper', 'Đi chơi trong ngày', 'Finish 10 games', 'Hoàn thành 10 lượt chơi', (p) => totalPlays(p) >= 10),
  B('plays-50', '🎫', 'silver', 'b-ticket', 'Season ticket', 'Vé cả mùa', 'Finish 50 games', 'Hoàn thành 50 lượt chơi', (p) => totalPlays(p) >= 50),
  B('plays-150', '🚂', 'gold', 'b-ticket', 'Rail pass', 'Vé tàu toàn tuyến', 'Finish 150 games', 'Hoàn thành 150 lượt chơi', (p) => totalPlays(p) >= 150),
  B('plays-500', '🌍', 'gold', 'b-globe', 'Around the world', 'Vòng quanh thế giới', 'Finish 500 games', 'Hoàn thành 500 lượt chơi', (p) => totalPlays(p) >= 500),

  // streaks
  B('streak-14', '🔥', 'gold', 'streak-7', 'Fortnight', 'Hai tuần liền', '14-day streak', 'Chuỗi 14 ngày', (p) => bestStreak(p) >= 14),
  B('streak-30', '🌋', 'gold', 'streak-7', 'Full moon cycle', 'Trọn một tuần trăng', '30-day streak', 'Chuỗi 30 ngày', (p) => bestStreak(p) >= 30),
  B('streak-60', '☀️', 'gold', 'b-sun', 'Two seasons', 'Hai mùa', '60-day streak', 'Chuỗi 60 ngày', (p) => bestStreak(p) >= 60),

  // stars
  B('stars-10', '⭐', 'bronze', 'b-star', 'Starry', 'Lấp lánh', 'Earn 10 stars across all games', 'Đạt tổng 10 sao', (p) => starTotal(p) >= 10),
  B('stars-30', '🌠', 'silver', 'b-star', 'Constellation', 'Chòm sao', 'Earn 30 stars across all games', 'Đạt tổng 30 sao', (p) => starTotal(p) >= 30),
  B('stars-60', '✨', 'gold', 'b-star', 'Milky Way', 'Dải Ngân Hà', 'Earn 60 stars across all games', 'Đạt tổng 60 sao', (p) => starTotal(p) >= 60),
  B('hard-5', '👑', 'gold', 'hard-3star', 'Iron will', 'Ý chí thép', '3 stars on Hard in 5 different games', '3 sao mức Khó ở 5 trò khác nhau', (p) => Object.values(p.games).filter((g) => (g.stars?.hard ?? 0) >= 3).length >= 5),

  // variety
  B('all-games', '🎪', 'gold', 'explorer', 'Try everything', 'Thử tất cả', 'Play every game at least once', 'Chơi mọi trò ít nhất một lần', (p) => playedAll(p)),
  B('all-maps', '🗺️', 'silver', 'b-map', 'Map room', 'Phòng bản đồ', 'Play every map game', 'Chơi mọi trò bản đồ', (p) => playedAll(p, 'maps')),
  B('all-flags', '🚩', 'silver', 'ff-perfect', 'Flag bearer', 'Người cầm cờ', 'Play every flag game', 'Chơi mọi trò lá cờ', (p) => playedAll(p, 'flags')),
  B('all-strategy', '♟️', 'silver', 'compass', 'Strategist', 'Nhà chiến lược', 'Play every strategy game', 'Chơi mọi trò chiến thuật', (p) => playedAll(p, 'strategy')),
  B('all-data', '📊', 'silver', 'b-ticket', 'Number cruncher', 'Bậc thầy con số', 'Play every data game', 'Chơi mọi trò số liệu', (p) => playedAll(p, 'data')),
  B('all-world', '🧳', 'silver', 'b-suitcase', 'Citizen of the world', 'Công dân thế giới', 'Play every people and time game', 'Chơi mọi trò con người và thời gian', (p) => playedAll(p, 'world')),

  // facts
  B('cards-10', '📖', 'bronze', 'b-book', 'Curious', 'Tò mò', 'Flip 10 fact cards', 'Lật 10 thẻ kiến thức', (p) => p.cards.length >= 10),
  B('cards-30', '📚', 'silver', 'b-book', 'Bookworm', 'Mọt sách', 'Flip 30 fact cards', 'Lật 30 thẻ kiến thức', (p) => p.cards.length >= 30),
  B('cards-50', '🎓', 'gold', 'b-book', 'Walking atlas', 'Tập bản đồ biết đi', 'Flip 50 fact cards', 'Lật 50 thẻ kiến thức', (p) => p.cards.length >= 50),

  // daily chests
  B('chest-1', '🧰', 'bronze', 'b-chest', 'First chest', 'Rương đầu tiên', 'Open a daily chest', 'Mở một rương ngày', (p) => (p.chests ?? 0) >= 1),
  B('chest-10', '💰', 'silver', 'b-chest', 'Treasure hunter', 'Thợ săn kho báu', 'Open 10 daily chests', 'Mở 10 rương ngày', (p) => (p.chests ?? 0) >= 10),
  B('chest-50', '👑', 'gold', 'b-chest', 'Dragon’s hoard', 'Kho báu của rồng', 'Open 50 daily chests', 'Mở 50 rương ngày', (p) => (p.chests ?? 0) >= 50),

  // new games
  B('jn-5', '🧳', 'bronze', 'b-suitcase', 'Backpacker', 'Dân phượt', 'Go on 5 journeys', 'Đi 5 hành trình', (p) => (p.games.journey?.plays ?? 0) >= 5),
  B('jn-perfect', '🛬', 'silver', 'b-suitcase', 'Smooth landing', 'Hạ cánh êm', 'Clear all 5 checkpoints of a journey', 'Vượt cả 5 trạm của một hành trình', (p) => !!p.flags['jn-perfect']),
  B('hl-perfect', '👋', 'silver', 'b-speech', 'Polyglot', 'Thông thạo nhiều thứ tiếng', 'Get all 10 greetings right', 'Đúng cả 10 lời chào', (p) => !!p.flags['hl-perfect']),
  B('mc-perfect', '🕰️', 'gold', 'b-clock', 'Perfect planner', 'Người lên lịch hoàn hảo', 'Book all 8 meetings with everyone in', 'Đặt cả 8 cuộc họp đủ người', (p) => !!p.flags['mc-perfect']),

  // account
  B('username', '🪪', 'bronze', 'b-at', 'Name tag', 'Bảng tên', 'Choose a username', 'Chọn tên người dùng', (p) => !!p.username),
  B('friend-1', '🤝', 'bronze', 'b-friends', 'Travel buddy', 'Bạn đồng hành', 'Add a friend', 'Thêm một người bạn', (p) => !!p.flags['friend-1']),
  B('friend-5', '👥', 'silver', 'b-friends', 'Tour group', 'Đoàn du lịch', 'Add 5 friends', 'Thêm 5 người bạn', (p) => !!p.flags['friend-5']),
  B('sync', '🔑', 'bronze', 'b-key', 'Spare key', 'Chìa khoá dự phòng', 'Create a sync code', 'Tạo mã đồng bộ', (p) => !!p.syncCode),
  B('map-open', '🧭', 'bronze', 'b-map', 'Armchair traveller', 'Du lịch qua bản đồ', 'Open a passport page from the world map', 'Mở một trang hộ chiếu từ bản đồ thế giới', (p) => !!p.flags['map-open']),

  // events
  B('winter-1', '❄️', 'silver', 'ev-snowflake', 'First snow', 'Tuyết đầu mùa', 'Play a winter event game', 'Chơi một trò sự kiện mùa đông', (p) => eventsOf(p, 'winter').some((e) => e.plays > 0)),
  B('winter-shop', '🛷', 'gold', 'ev-sleigh', 'Winter collector', 'Nhà sưu tầm mùa đông', 'Own all four winter items in one year', 'Có đủ bốn vật phẩm mùa đông trong một năm', (p) => eventsOf(p, 'winter').some((e) => e.items.length >= 4)),
  B('lunar-1', '🧧', 'silver', 'ev-envelope', 'Lucky money', 'Lộc đầu năm', 'Play a Lunar New Year event game', 'Chơi một trò sự kiện Tết', (p) => eventsOf(p, 'lunar').some((e) => e.plays > 0)),
  B('lunar-shop', '🐉', 'gold', 'ev-dragon', 'Spring collector', 'Nhà sưu tầm mùa xuân', 'Own all four Lunar New Year items in one year', 'Có đủ bốn vật phẩm Tết trong một năm', (p) => eventsOf(p, 'lunar').some((e) => e.items.length >= 4)),
);

/* ---------------- items ---------------- */

/** Cosmetic collectibles, unlocked by reaching a level. */
export interface ItemDef {
  id: string;
  icon: string;
  level: number;
  name: { en: string; vi: string };
}

export const ITEMS: ItemDef[] = [
  { id: 'coral', icon: '🪸', level: 1, name: { en: 'Coral globe', vi: 'Địa cầu san hô' } },
  { id: 'plane', icon: '✈️', level: 1, name: { en: 'Paper plane', vi: 'Máy bay giấy' } },
  { id: 'compass', icon: '🧭', level: 1, name: { en: 'Brass compass', vi: 'La bàn đồng' } },
  { id: 'lotus', icon: '🪷', level: 2, name: { en: 'Lotus stamp', vi: 'Con dấu sen' } },
  { id: 'lantern', icon: '🏮', level: 3, name: { en: 'Hội An lantern', vi: 'Đèn lồng Hội An' } },
  { id: 'kite', icon: '🪁', level: 4, name: { en: 'Kite', vi: 'Cánh diều' } },
  { id: 'balloon', icon: '🎈', level: 5, name: { en: 'Weather balloon', vi: 'Bóng thám không' } },
  { id: 'telescope', icon: '🔭', level: 6, name: { en: 'Telescope', vi: 'Kính viễn vọng' } },
  { id: 'ship', icon: '⛵', level: 8, name: { en: 'Sailing ship', vi: 'Thuyền buồm' } },
  { id: 'volcano', icon: '🌋', level: 10, name: { en: 'Volcano', vi: 'Núi lửa' } },
  { id: 'aurora', icon: '🌌', level: 12, name: { en: 'Aurora', vi: 'Cực quang' } },
  { id: 'satellite', icon: '🛰️', level: 15, name: { en: 'Satellite', vi: 'Vệ tinh' } },
];

export const unlockedItems = (xp: number) => ITEMS.filter((i) => i.level <= levelInfo(xp).level);

/* ---------------- context ---------------- */

export interface FinishInput {
  slug: string;
  points: number;
  stamps: string[];
  /** extra achievement flags, e.g. { 'ts-3star': true } */
  flags?: Record<string, boolean>;
  /** set when the run belongs to today's daily challenge */
  daily?: { date: string; total: number } | null;
  meta?: Record<string, unknown>;
  difficulty?: Difficulty;
  /** games with their own star rule pass it here */
  stars?: number;
  /** extra XP earned in the run (combos, speed) */
  bonusXp?: number;
}

export interface FinishResult {
  stars: number;
  newBest: boolean;
  xpGained: number;
  levelBefore: number;
  levelAfter: number;
  newBadges: BadgeDef[];
  newStamps: string[];
  dailyCompleted: boolean;
  streak: number;
  submitted: 'ok' | 'offline' | 'rejected' | 'no-nickname' | 'local';
  /** Event tokens earned (0 when no event is live). */
  tokens: number;
}

interface ProgressCtx {
  progress: Progress;
  ready: boolean;
  setNickname: (name: string) => Promise<{ status: 'ok' | 'offline' } | { status: 'invalid'; message: string }>;
  dismissNickname: () => void;
  finishGame: (input: FinishInput) => Promise<FinishResult>;
  collectCard: (id: number) => void;
  reset: () => void;
  /** Saves display name and/or username online (username must be unique). */
  setProfile: (p: { nickname?: string; username?: string }) => Promise<void>;
  setFlag: (flag: string) => void;
  /** Buys a limited event item with tokens. */
  buyItem: (eventKey: string, itemId: string, cost: number) => boolean;
  /** Uploads progress and returns the sync code. */
  syncNow: () => Promise<string>;
  /** Replaces this device's progress with the one saved under a sync code. */
  restore: (code: string) => Promise<void>;
  /** Forgets the sync code locally (after it was rotated, it is set to the new one). */
  setSyncCode: (code: string | null) => void;
}

const Ctx = createContext<ProgressCtx | null>(null);

function previousDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Progress>(fresh);
  const [ready, setReady] = useState(false);
  const ref = useRef(progress);
  ref.current = progress;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setProgress({ ...fresh(), ...JSON.parse(raw) });
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(ref.current));
    } catch {}
    setReady(true);
  }, []);

  const save = useCallback((p: Progress) => {
    ref.current = p;
    setProgress(p);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch {}
  }, []);

  const setNickname = useCallback(async (name: string) => {
    const nickname = cleanNickname(name);
    try {
      await api.setNickname(ref.current.playerId, nickname);
      save({ ...ref.current, nickname, nicknameAsked: true });
      return { status: 'ok' as const };
    } catch (e) {
      // The server rejected it: don't keep a nickname that can never be submitted.
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) return { status: 'invalid' as const, message: e.message };
      // Unreachable: keep it locally, scores will be sent when the server is back.
      save({ ...ref.current, nickname, nicknameAsked: true });
      return { status: 'offline' as const };
    }
  }, [save]);

  const dismissNickname = useCallback(() => save({ ...ref.current, nicknameAsked: true }), [save]);

  const collectCard = useCallback(
    (id: number) => {
      if (!ref.current.cards.includes(id)) save({ ...ref.current, cards: [...ref.current.cards, id] });
    },
    [save],
  );

  const finishGame = useCallback(async (input: FinishInput): Promise<FinishResult> => {
    const before = ref.current;
    const meta = gameMeta(input.slug);
    const ratio = meta ? Math.min(1, input.points / meta.maxPoints) : 0;
    const difficulty = input.difficulty ?? 'normal';
    // Daily challenge games give ×1.5 XP.
    let xpGained = Math.round((10 + ratio * 40) * DIFF_XP[difficulty] * (input.daily ? 1.5 : 1)) + Math.round(input.bonusXp ?? 0);
    const stars = input.stars ?? (meta ? starsFor(input.points, meta.maxPoints) : 0);

    const prevGame = before.games[input.slug] ?? { plays: 0, best: 0 };
    const newStamps = [...new Set(input.stamps.map((s) => s.toUpperCase()))].filter((s) => !before.stamps.includes(s));

    let daily = before.daily;
    let streak = before.streak;
    let dailyCompleted = false;
    if (input.daily) {
      const done = daily.date === input.daily.date ? daily.done : [];
      const wasComplete = done.length >= input.daily.total;
      const nextDone = done.includes(input.slug) ? done : [...done, input.slug];
      daily = { date: input.daily.date, done: nextDone };
      if (!wasComplete && nextDone.length >= input.daily.total) {
        dailyCompleted = true;
        xpGained += DAILY_CHEST_XP;
        streak = {
          count: streak.last === previousDay(input.daily.date) ? streak.count + 1 : streak.last === input.daily.date ? streak.count : 1,
          last: input.daily.date,
        };
        streak.best = Math.max(before.streak.best ?? before.streak.count, streak.count);
      }
    }

    const stampLog = { ...before.stampLog };
    const today = new Date().toISOString().slice(0, 10);
    for (const code of new Set(input.stamps.map((s) => s.toUpperCase()))) {
      const prev = stampLog[code];
      stampLog[code] = prev ? { ...prev, n: prev.n + 1 } : { n: 1, first: today, game: input.slug };
    }

    // Event tokens: any game while an event is live; event games only once they have opened.
    let tokens = 0;
    let events = before.events;
    const live = liveEvent();
    if (live) {
      const ev = eventOfGame(input.slug);
      const counts = !ev || (ev.id === live.def.id && todayKey() >= gameOpensOn(live, input.slug));
      if (counts) {
        tokens = tokensFor(input.slug, stars);
        const cur = before.events?.[live.key] ?? { tokens: 0, items: [], plays: 0 };
        events = { ...before.events, [live.key]: { ...cur, tokens: cur.tokens + tokens, plays: cur.plays + (ev ? 1 : 0) } };
      }
    }

    const next: Progress = {
      ...before,
      events,
      chests: (before.chests ?? 0) + (dailyCompleted ? 1 : 0),
      history: [...(before.history ?? []), { s: input.slug, p: Math.round(input.points), t: Date.now() }].slice(-300),
      xp: before.xp + xpGained,
      stamps: [...before.stamps, ...newStamps],
      stampLog,
      games: {
        ...before.games,
        [input.slug]: {
          plays: prevGame.plays + 1,
          best: Math.max(prevGame.best, input.points),
          stars: { ...prevGame.stars, [difficulty]: Math.max(prevGame.stars?.[difficulty] ?? 0, stars) },
        },
      },
      daily,
      streak,
      flags: { ...before.flags, ...(input.flags ?? {}) },
    };
    const newBadges = BADGES.filter((b) => !next.badges.includes(b.id) && b.test(next));
    next.badges = [...next.badges, ...newBadges.map((b) => b.id)];
    save(next);

    // Event games played outside their event (preview) stay on this device.
    const ev = eventOfGame(input.slug);
    const previewRun = !!ev && eventWindow(ev).status !== 'live';
    let submitted: FinishResult['submitted'] = 'no-nickname';
    if (!readSettings().onlineScores || previewRun) submitted = 'local';
    else if (next.nickname) {
      try {
        await api.submitScore({
          playerId: next.playerId,
          nickname: next.nickname,
          gameSlug: input.slug,
          points: Math.round(input.points),
          daily: !!input.daily,
          meta: { ...input.meta, difficulty },
          xp: next.xp,
          streak: next.streak.count,
          bestStreak: bestStreak(next),
        });
        submitted = 'ok';
        invalidate('lb.');
      } catch (e) {
        submitted = e instanceof ApiError && e.status >= 400 && e.status < 500 ? 'rejected' : 'offline';
      }
      // Keep the online copy fresh for players who turned on sync.
      if (next.syncCode && submitted === 'ok') api.uploadSync(next.playerId, next).then(
        (r) => save({ ...ref.current, syncedAt: r.savedAt }),
        () => {},
      );
    }

    return {
      stars,
      newBest: prevGame.plays > 0 && input.points > prevGame.best,
      xpGained,
      levelBefore: levelInfo(before.xp).level,
      levelAfter: levelInfo(next.xp).level,
      newBadges,
      newStamps,
      dailyCompleted,
      streak: next.streak.count,
      submitted,
      tokens,
    };
  }, [save]);

  const reset = useCallback(() => {
    const keepId = ref.current.playerId;
    save({ ...fresh(), playerId: keepId });
  }, [save]);

  const setProfile = useCallback(async (p: { nickname?: string; username?: string }) => {
    const body = { ...p, nickname: p.nickname ? cleanNickname(p.nickname) : p.nickname };
    // A new player needs a display name with their first save.
    if (!body.nickname && !ref.current.nickname) throw new ApiError('Choose a display name first', 400);
    const r = await api.updateProfile(ref.current.playerId, { nickname: body.nickname ?? ref.current.nickname!, ...(body.username ? { username: body.username } : {}) });
    const next = { ...ref.current, nickname: r.nickname, username: r.username, nicknameAsked: true };
    const fresh = BADGES.filter((b) => !next.badges.includes(b.id) && b.test(next));
    next.badges = [...next.badges, ...fresh.map((b) => b.id)];
    save(next);
    invalidate('lb.');
  }, [save]);

  const setFlag = useCallback((flag: string) => {
    const cur = ref.current;
    if (cur.flags[flag]) return;
    const next = { ...cur, flags: { ...cur.flags, [flag]: true } };
    const fresh = BADGES.filter((b) => !next.badges.includes(b.id) && b.test(next));
    next.badges = [...next.badges, ...fresh.map((b) => b.id)];
    save(next);
  }, [save]);

  const buyItem = useCallback((eventKey: string, itemId: string, cost: number) => {
    const cur = ref.current;
    const ev = cur.events?.[eventKey] ?? { tokens: 0, items: [], plays: 0 };
    if (ev.items.includes(itemId) || ev.tokens < cost) return false;
    const next = { ...cur, events: { ...cur.events, [eventKey]: { ...ev, tokens: ev.tokens - cost, items: [...ev.items, itemId] } } };
    const fresh = BADGES.filter((b) => !next.badges.includes(b.id) && b.test(next));
    next.badges = [...next.badges, ...fresh.map((b) => b.id)];
    save(next);
    return true;
  }, [save]);

  const syncNow = useCallback(async () => {
    const cur = ref.current;
    if (!cur.nickname) throw new ApiError('Choose a display name first', 400);
    // Make sure the player exists online before saving.
    await api.updateProfile(cur.playerId, { nickname: cur.nickname });
    const r = await api.uploadSync(cur.playerId, { ...cur, syncCode: null });
    const next = { ...ref.current, syncCode: r.code, syncedAt: r.savedAt };
    const fresh = BADGES.filter((b) => !next.badges.includes(b.id) && b.test(next));
    next.badges = [...next.badges, ...fresh.map((b) => b.id)];
    save(next);
    return r.code;
  }, [save]);

  const restore = useCallback(async (code: string) => {
    const r = await api.restore(code);
    const saved = (r.progress ?? {}) as Partial<Progress>;
    save({
      ...fresh(),
      ...saved,
      playerId: r.playerId,
      nickname: r.nickname,
      username: r.username,
      nicknameAsked: true,
      syncCode: code.toUpperCase().replace(/[^A-Z0-9]/g, ''),
      syncedAt: new Date().toISOString(),
    });
    invalidate('lb.');
  }, [save]);

  const setSyncCode = useCallback((code: string | null) => save({ ...ref.current, syncCode: code }), [save]);

  // Older players never reported level/streak: send them once per visit.
  useEffect(() => {
    if (!ready || !progress.nickname || !readSettings().onlineScores) return;
    api.reportStats(progress.playerId, { xp: progress.xp, streak: progress.streak.count, bestStreak: bestStreak(progress) }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const value = useMemo(
    () => ({ progress, ready, setNickname, dismissNickname, finishGame, collectCard, reset, setProfile, setFlag, buyItem, syncNow, restore, setSyncCode }),
    [progress, ready, setNickname, dismissNickname, finishGame, collectCard, reset, setProfile, setFlag, buyItem, syncNow, restore, setSyncCode],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProgress() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useProgress must be used inside ProgressProvider');
  return c;
}
