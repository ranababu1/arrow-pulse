// Period math for Arrowlock tournaments.
//
// Google Play Games Services resets daily leaderboards at "midnight Pacific
// Daylight Time all year long" (UTC-7, no DST shift) and weekly leaderboards at
// midnight between Saturday and Sunday in that same offset. We mirror that
// exactly: a fixed UTC-7 offset, so every period is aligned with the real
// leaderboard reset and a day is always 24 hours.
// Source: https://developers.google.com/games/services/common/concepts/leaderboards

export const RESET_OFFSET_HOURS = -7;

/**
 * Length of the results window at the end of every period. During the last
 * RESULTS_WINDOW_MINUTES before ends_at the period is in phase "results"
 * (play is closed and the period's winners are shown); before that it is "open".
 */
export const RESULTS_WINDOW_MINUTES = 60;
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const OFFSET_MS = RESET_OFFSET_HOURS * HOUR;

export type TournamentKind = 'daily' | 'weekly' | 'monthly';
export type Phase = 'open' | 'results';

export interface Period {
  period_id: string;
  starts_at: string;
  ends_at: string;
}

/** closes_at = ends_at minus the results window. */
export function closesAt(p: Period): string {
  return iso(Date.parse(p.ends_at) - RESULTS_WINDOW_MINUTES * 60_000);
}

/** "open" before closes_at, "results" from closes_at until ends_at. */
export function phaseAt(p: Period, nowMs: number): Phase {
  return nowMs < Date.parse(closesAt(p)) ? 'open' : 'results';
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function iso(ms: number): string {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Wall-clock (UTC-7) fields of an instant. */
function local(ms: number) {
  const d = new Date(ms + OFFSET_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay() };
}

/** Instant (epoch ms) of local midnight for the given local date. */
function localMidnight(y: number, m: number, d: number): number {
  return Date.UTC(y, m, d) - OFFSET_MS;
}

export function dailyPeriod(nowMs: number): Period {
  const { y, m, d } = local(nowMs);
  const start = localMidnight(y, m, d);
  return { period_id: `${y}-${pad(m + 1)}-${pad(d)}`, starts_at: iso(start), ends_at: iso(start + DAY) };
}

export function monthlyPeriod(nowMs: number): Period {
  const { y, m } = local(nowMs);
  return {
    period_id: `${y}-${pad(m + 1)}`,
    starts_at: iso(localMidnight(y, m, 1)),
    ends_at: iso(localMidnight(y, m + 1, 1)),
  };
}

/**
 * Weekly period: Sunday 00:00 to next Sunday 00:00 (UTC-7).
 *
 * period_id = "YYYY-Www" where
 *   YYYY = calendar year of the week's SATURDAY (its last day),
 *   ww   = 2-digit week number, week 1 being the Sunday-start week that
 *          contains January 1 of YYYY.
 * Every week has exactly one Saturday, so each week gets exactly one id (unique
 * and increasing), and week 1 always exists. Numbers run 01..53.
 */
export function weeklyPeriod(nowMs: number): Period {
  const { y, m, d, dow } = local(nowMs);
  const sundayUtcDay = Date.UTC(y, m, d - dow); // local Sunday date as UTC midnight
  const startMs = sundayUtcDay - OFFSET_MS;
  const saturday = new Date(sundayUtcDay + 6 * DAY);
  const wy = saturday.getUTCFullYear();
  const jan1 = new Date(Date.UTC(wy, 0, 1));
  const week1Sunday = Date.UTC(wy, 0, 1 - jan1.getUTCDay());
  const week = Math.round((sundayUtcDay - week1Sunday) / (7 * DAY)) + 1;
  return { period_id: `${wy}-W${pad(week)}`, starts_at: iso(startMs), ends_at: iso(startMs + 7 * DAY) };
}

export function periodFor(kind: TournamentKind, nowMs: number): Period {
  switch (kind) {
    case 'daily':
      return dailyPeriod(nowMs);
    case 'weekly':
      return weeklyPeriod(nowMs);
    case 'monthly':
      return monthlyPeriod(nowMs);
  }
}
