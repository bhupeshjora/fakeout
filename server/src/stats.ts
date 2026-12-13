import { flagEmoji } from './names';

export interface BoardRow {
  handle: string;
  flag: string;
  streak: number;
  slain: number;
}

export interface PlayerProfile {
  token: string;
  handle: string;
  flag: string;
  streak: number;
  best: number;
  slain: number;
  dayKey: string;
  dayStreak: number;
  daySlain: number;
}

export interface StatsSnapshot {
  online: number;
  peakOnline: number;
  activeMatches: number;
  totalDuels: number;
  totalRounds: number;
  totalFakeouts: number;
  biggestStreak: number;
  dau: number;
  visits: number;
  startedAt: string;
}

function dayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function nonNeg(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}

export class StatsStore {
  startedAt = new Date().toISOString();
  peakOnline = 0;
  activeMatches = 0;
  totalDuels = 0;
  totalRounds = 0;
  totalFakeouts = 0;
  biggestStreak = 0;
  visits = 0;
  tickers: string[] = [];

  private online = 0;
  private dau = new Set<string>();
  private dauDay = dayKey();
  private restoredDau = 0;
  private profiles = new Map<string, PlayerProfile>();

  setOnline(count: number): void {
    this.online = count;
    if (count > this.peakOnline) this.peakOnline = count;
  }

  noteVisit(token: string): void {
    this.rollDay();
    this.visits += 1;
    if (token) this.dau.add(token);
  }

  snapshot(): StatsSnapshot {
    this.rollDay();
    return {
      online: this.online,
      peakOnline: this.peakOnline,
      activeMatches: this.activeMatches,
      totalDuels: this.totalDuels,
      totalRounds: this.totalRounds,
      totalFakeouts: this.totalFakeouts,
      biggestStreak: this.biggestStreak,
      dau: Math.max(this.dau.size, this.restoredDau),
      visits: this.visits,
      startedAt: this.startedAt,
    };
  }

  restore(body: unknown): StatsSnapshot {
    const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const take = (key: keyof StatsSnapshot, apply: (n: number) => void) => {
      const n = nonNeg(record[key]);
      if (n !== null) apply(n);
    };
    take('totalDuels', (n) => { this.totalDuels = Math.max(this.totalDuels, n); });
    take('totalRounds', (n) => { this.totalRounds = Math.max(this.totalRounds, n); });
    take('totalFakeouts', (n) => { this.totalFakeouts = Math.max(this.totalFakeouts, n); });
    take('biggestStreak', (n) => { this.biggestStreak = Math.max(this.biggestStreak, n); });
    take('visits', (n) => { this.visits = Math.max(this.visits, n); });
    take('peakOnline', (n) => { this.peakOnline = Math.max(this.peakOnline, n); });
    const dau = nonNeg(record.dau);
    if (dau !== null) this.restoredDau = Math.max(this.restoredDau, dau);
    if (typeof record.startedAt === 'string' && !Number.isNaN(Date.parse(record.startedAt))) {
      if (Date.parse(record.startedAt) < Date.parse(this.startedAt)) this.startedAt = record.startedAt;
    }
    return this.snapshot();
  }

  remember(input: {
    token: string;
    handle: string;
    flag: string;
    streak: number;
    best: number;
    slain: number;
  }): PlayerProfile {
    this.rollDay();
    const today = dayKey();
    const prev = this.profiles.get(input.token);
    if (prev) {
      prev.handle = input.handle;
      prev.flag = input.flag;
      return prev;
    }
    const streak = clamp(input.streak);
    const best = clamp(Math.max(input.best, streak));
    const slain = clamp(input.slain);
    const profile: PlayerProfile = {
      token: input.token,
      handle: input.handle,
      flag: input.flag,
      streak,
      best,
      slain,
      dayKey: today,
      dayStreak: streak,
      daySlain: slain,
    };
    this.profiles.set(input.token, profile);
    if (profile.best > this.biggestStreak) this.biggestStreak = profile.best;
    return profile;
  }

  get(token: string): PlayerProfile | undefined {
    return this.profiles.get(token);
  }

  commit(profile: PlayerProfile): void {
    this.rollDay();
    const today = dayKey();
    if (profile.dayKey !== today) {
      profile.dayKey = today;
      profile.dayStreak = profile.streak;
      profile.daySlain = profile.slain;
    } else {
      profile.dayStreak = Math.max(profile.dayStreak, profile.streak);
      profile.daySlain = Math.max(profile.daySlain, profile.slain);
    }
    profile.best = Math.max(profile.best, profile.streak);
    if (profile.best > this.biggestStreak) this.biggestStreak = profile.best;
    this.profiles.set(profile.token, profile);
  }

  activeBoard(onlineTokens: Set<string>): BoardRow[] {
    const rows: BoardRow[] = [];
    for (const token of onlineTokens) {
      const profile = this.profiles.get(token);
      if (!profile || profile.streak <= 0) continue;
      rows.push({
        handle: profile.handle,
        flag: profile.flag,
        streak: profile.streak,
        slain: profile.slain,
      });
    }
    rows.sort((a, b) => b.streak - a.streak || b.slain - a.slain);
    return rows.slice(0, 10);
  }

  dailyBoard(): BoardRow[] {
    this.rollDay();
    const today = dayKey();
    const rows: BoardRow[] = [];
    for (const profile of this.profiles.values()) {
      if (profile.dayKey !== today || profile.dayStreak <= 0) continue;
      rows.push({
        handle: profile.handle,
        flag: profile.flag,
        streak: profile.dayStreak,
        slain: profile.daySlain,
      });
    }
    rows.sort((a, b) => b.streak - a.streak || b.slain - a.slain);
    return rows.slice(0, 10);
  }

  pushTicker(text: string): void {
    this.tickers.unshift(text);
    if (this.tickers.length > 12) this.tickers.length = 12;
  }

  shatterLine(flag: string, handle: string, slain: number): string {
    return `${flagEmoji(flag)} ${handle} just shattered a 🔥 ${slain} streak!`;
  }

  streakLine(flag: string, handle: string, streak: number): string {
    return `${flagEmoji(flag)} ${handle} is on a 🔥 ${streak} streak!`;
  }

  private rollDay(): void {
    const today = dayKey();
    if (today !== this.dauDay) {
      this.dauDay = today;
      this.dau.clear();
      this.restoredDau = 0;
    }
  }
}

function clamp(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(999, Math.floor(n));
}

export const stats = new StatsStore();
