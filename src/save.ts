import { MISSIONS, STAT_IDS, noStats, refillMissions, type ActiveMission, type Stats } from './missions';
import { VEHICLES } from './render/vehicles';
import type { RunSnapshot } from './sim/sim';

const KEY = 'roady-cross:save';
const BACKUP = 'roady-cross:backup';

export interface SavedRun extends RunSnapshot {
  stats: Stats;
  /** The record this drive set out to beat. */
  bestBefore: number;
}

export interface SaveData {
  v: 1;
  corn: number;
  best: number;
  owned: string[];
  vehicle: string;
  /** Vehicles unlocked but not looked at yet. */
  fresh: string[];
  freeEggs: number;
  stats: Stats;
  missions: ActiveMission[];
  missionsDone: number;
  daily: { last: string; streak: number };
  settings: { music: boolean; sfx: boolean; haptics: boolean };
  seen: { drive: boolean; honk: boolean };
  run: SavedRun | null;
}

export function newSave(): SaveData {
  return {
    v: 1, corn: 0, best: 0, owned: ['red'], vehicle: 'red', fresh: [], freeEggs: 0, stats: noStats(),
    missions: refillMissions([], 0, 0), missionsDone: 0, daily: { last: '', streak: 0 },
    settings: { music: true, sfx: true, haptics: true }, seen: { drive: false, honk: false }, run: null,
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback);
const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

function readStats(v: unknown): Stats {
  const stats = noStats();
  if (isObject(v)) for (const id of STAT_IDS) stats[id] = count(v[id]);
  return stats;
}

function readRun(v: unknown): SavedRun | null {
  if (!isObject(v)) return null;
  const { seed, row, col, maxRow } = v;
  if (![seed, row, col, maxRow].every((n) => Number.isInteger(n))) return null;
  if ((maxRow as number) < 1 || (maxRow as number) > 50_000 || (row as number) < 0 || (row as number) > (maxRow as number) || Math.abs(col as number) > 4) return null;
  return {
    seed: seed as number, row: row as number, col: col as number, maxRow: maxRow as number, corn: count(v.corn),
    spare: flag(v.spare, false), revives: count(v.revives), stats: readStats(v.stats), bestBefore: count(v.bestBefore),
    taken: Array.isArray(v.taken) ? v.taken.filter((t): t is string => typeof t === 'string' && /^-?\d+:(p|-?\d+)$/.test(t)) : [],
  };
}

/** Rebuilds a save field by field, so damaged or older data keeps whatever is still usable. */
export function parseSave(text: string | null): SaveData | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw)) return null;
  const save = newSave();
  const known = (v: unknown): string[] => (Array.isArray(v) ? VEHICLES.map((c) => c.id).filter((id) => v.includes(id)) : []);
  save.corn = count(raw.corn);
  save.best = count(raw.best);
  save.owned = [...new Set(['red', ...known(raw.owned)])];
  save.vehicle = save.owned.includes(raw.vehicle as string) ? (raw.vehicle as string) : 'red';
  save.fresh = known(raw.fresh).filter((id) => save.owned.includes(id));
  save.freeEggs = count(raw.freeEggs);
  save.stats = readStats(raw.stats);
  save.missionsDone = count(raw.missionsDone);
  if (Array.isArray(raw.missions)) {
    const missions = raw.missions.filter(isObject)
      .filter((m) => MISSIONS.some((k) => k.id === m.id && k.goals.includes(m.goal as number)))
      .map((m) => ({ id: m.id as string, goal: m.goal as number, progress: count(m.progress), reward: count(m.reward, 20) }));
    save.missions = refillMissions(missions.slice(0, 3), save.missionsDone, save.best);
  }
  if (isObject(raw.daily)) save.daily = { last: typeof raw.daily.last === 'string' ? raw.daily.last : '', streak: count(raw.daily.streak) };
  if (isObject(raw.settings)) {
    const { music, sfx, haptics } = raw.settings;
    save.settings = { music: flag(music, true), sfx: flag(sfx, true), haptics: flag(haptics, true) };
  }
  if (isObject(raw.seen)) save.seen = { drive: flag(raw.seen.drive, false), honk: flag(raw.seen.honk, false) };
  save.run = readRun(raw.run);
  return save;
}

/** localStorage with a backup copy. Falls back to memory when the browser blocks storage. */
export class Store {
  data: SaveData;
  /** False in private modes that refuse storage; the game then warns that progress is temporary. */
  persistent = true;
  private timer = 0;

  constructor() {
    this.data = this.read() ?? newSave();
    // Ask the browser not to evict progress when the device runs low on space.
    navigator.storage?.persist?.().catch(() => {});
  }

  private read(): SaveData | null {
    try {
      const main = parseSave(localStorage.getItem(KEY));
      if (main) return main;
      return parseSave(localStorage.getItem(BACKUP));
    } catch {
      this.persistent = false;
      return null;
    }
  }

  /** Another tab saved; pick up its progress. */
  reload() {
    this.data = this.read() ?? this.data;
  }

  /** Saves soon, folding bursts of changes into one write. */
  touch() {
    if (this.timer) return;
    this.timer = window.setTimeout(() => this.flush(), 250);
  }

  flush() {
    window.clearTimeout(this.timer);
    this.timer = 0;
    try {
      const text = JSON.stringify(this.data);
      const previous = localStorage.getItem(KEY);
      if (previous && previous !== text) localStorage.setItem(BACKUP, previous);
      localStorage.setItem(KEY, text);
      this.persistent = true;
    } catch {
      this.persistent = false;
    }
  }

  reset() {
    const { settings } = this.data;
    this.data = { ...newSave(), settings };
    try {
      localStorage.removeItem(BACKUP);
      localStorage.removeItem(KEY);
    } catch {
      this.persistent = false;
    }
    this.flush();
  }
}

export const EGG_PRICE = 100;
export const REVIVE_PRICE = 50;
export const DAILY_CORN = [20, 25, 30, 40, 50, 60, 0];

export function dayStamp(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export interface DailyGift {
  /** 0 to 6 through the week. Day seven is an egg instead of corn. */
  day: number;
  corn: number;
  egg: boolean;
}

export function dailyGift(daily: SaveData['daily'], now = new Date()): DailyGift | null {
  const today = dayStamp(now);
  // ">=" rather than "===": turning the clock back should not hand out a second gift.
  if (daily.last && daily.last >= today) return null;
  const yesterday = dayStamp(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const streak = daily.last === yesterday ? daily.streak : 0;
  const day = streak % 7;
  return { day, corn: DAILY_CORN[day], egg: day === 6 };
}
