export interface AvailDay {
  day: string;
  status: string;
  canStart: boolean;
}

/** Shop-level calendar used to tell a real closed day from an unpublished month. */
export interface ShopCalendar {
  /** 0 = Sunday … 6 = Saturday. Empty when the shop has no regular weekday off. */
  weeklyClosed: number[];
  /**
   * True when the published calendar has a long closure (winter shutdown or a
   * shop that has not reopened). Trailing unpublished months then stay closed.
   */
  seasonal: boolean;
  lastOperatingDay: string | null;
  horizonEnd: string | null;
  byDay: Record<string, AvailDay>;
}

const BLOCKING = new Set(["scheduled", "setup_time", "not_available_yet"]);
const OPERATING = new Set(["reservable", "scheduled", "setup_time"]);
const WEEKLY_MIN_OCCURRENCES = 3;
const WEEKLY_CLOSE_RATIO = 0.75;
const SEASONAL_STREAK = 14;

/** Inclusive calendar walk from `start` through `end`, using UTC dates. */
export function eachDateInclusive(start: string, end: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) {
    return [];
  }
  const out: string[] = [];
  let day = start;
  while (day <= end && out.length < 400) {
    out.push(day);
    day = addUtcDay(day);
  }
  return out;
}

export function dateDiffDays(start: string, end: string): number {
  const [ys, ms, ds] = start.split("-").map(Number);
  const [ye, me, de] = end.split("-").map(Number);
  const a = Date.UTC(ys, ms - 1, ds);
  const b = Date.UTC(ye, me - 1, de);
  return Math.round((b - a) / 86400000);
}

export function addUtcDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}

/** UTC weekday: 0 = Sunday … 6 = Saturday. */
export function weekdayUtc(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

function isOperating(status: string): boolean {
  return OPERATING.has(status);
}

function isBlocking(status: string): boolean {
  return BLOCKING.has(status);
}

/**
 * Regular weekday(s) off, inferred from months where the shop actually operated.
 * A weekday counts when it is closed on most of those occurrences. If every
 * weekday looks closed, the shop is seasonally shut rather than weekly-off.
 */
export function inferWeeklyClosedDays(days: AvailDay[]): number[] {
  const operatingMonths = new Set<string>();
  for (const row of days) {
    if (isOperating(row.status)) operatingMonths.add(monthKey(row.day));
  }
  if (!operatingMonths.size) return [];

  const occ = [0, 0, 0, 0, 0, 0, 0];
  const closed = [0, 0, 0, 0, 0, 0, 0];
  for (const row of days) {
    if (!operatingMonths.has(monthKey(row.day))) continue;
    const dow = weekdayUtc(row.day);
    occ[dow]++;
    if (row.status === "store_close") closed[dow]++;
  }

  const weekly: number[] = [];
  for (let dow = 0; dow < 7; dow++) {
    if (occ[dow] >= WEEKLY_MIN_OCCURRENCES && closed[dow] / occ[dow] >= WEEKLY_CLOSE_RATIO) {
      weekly.push(dow);
    }
  }
  return weekly.length === 7 ? [] : weekly;
}

function longestClosedStreak(days: AvailDay[]): number {
  const sorted = [...days].sort((a, b) => a.day.localeCompare(b.day));
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const row of sorted) {
    if (row.status !== "store_close") {
      run = 0;
      prev = row.day;
      continue;
    }
    if (prev && addUtcDay(prev) === row.day) run++;
    else run = 1;
    if (run > best) best = run;
    prev = row.day;
  }
  return best;
}

export function buildShopCalendar(days: AvailDay[]): ShopCalendar {
  const byDay: Record<string, AvailDay> = {};
  let lastOperatingDay: string | null = null;
  let horizonEnd: string | null = null;
  for (const row of days) {
    byDay[row.day] = row;
    if (!horizonEnd || row.day > horizonEnd) horizonEnd = row.day;
    if (isOperating(row.status) && (!lastOperatingDay || row.day > lastOperatingDay)) {
      lastOperatingDay = row.day;
    }
  }
  // Ignore unpublished lockout months: a year-round shop whose future calendar
  // is still marked store_close would otherwise look like a winter shutdown.
  const published = days.filter((row) => row.canStart || isOperating(row.status));
  return {
    weeklyClosed: inferWeeklyClosedDays(days),
    seasonal: longestClosedStreak(published) >= SEASONAL_STREAK,
    lastOperatingDay,
    horizonEnd,
    byDay,
  };
}

function weeklyClosedOn(day: string, calendar: ShopCalendar | undefined): boolean {
  return Boolean(calendar?.weeklyClosed.includes(weekdayUtc(day)));
}

/**
 * A month the official site has not opened yet: every day is `store_close`
 * with `can_start=false`, after the last day the shop actually operated.
 * Year-round shops treat those days as open, except the usual weekday off.
 * Seasonal shops keep the trailing close, because that is usually winter.
 */
export function isUnpublishedLockout(day: string, calendar: ShopCalendar | undefined): boolean {
  if (!calendar || calendar.seasonal) return false;
  if (calendar.horizonEnd && day > calendar.horizonEnd) return true;
  if (calendar.lastOperatingDay && day <= calendar.lastOperatingDay) return false;
  const row = calendar.byDay[day];
  if (!row) return Boolean(calendar.horizonEnd && day > calendar.horizonEnd);
  return row.status === "store_close" && !row.canStart;
}

/** Pick-up or return is refused when the branch itself is closed. */
export function shopClosedForHandover(day: string, calendar: ShopCalendar | undefined): boolean {
  if (!calendar) return false;
  if (calendar.horizonEnd != null && day > calendar.horizonEnd) {
    return calendar.seasonal || weeklyClosedOn(day, calendar);
  }
  if (isUnpublishedLockout(day, calendar)) {
    return weeklyClosedOn(day, calendar);
  }
  const row = calendar.byDay[day];
  if (!row) return weeklyClosedOn(day, calendar);
  return row.status === "store_close";
}

function unitDayOpen(
  row: AvailDay | undefined,
  day: string,
  handover: boolean,
  calendar: ShopCalendar | undefined,
): boolean {
  if (handover && shopClosedForHandover(day, calendar)) return false;
  if (handover && weeklyClosedOn(day, calendar) && isUnpublishedLockout(day, calendar)) return false;

  if (!row) {
    if (!calendar) return false;
    if (calendar.horizonEnd && day > calendar.horizonEnd) {
      if (calendar.seasonal) return false;
      return !handover || !weeklyClosedOn(day, calendar);
    }
    return isUnpublishedLockout(day, calendar);
  }
  if (isBlocking(row.status)) return false;
  if (row.status === "reservable") return true;
  if (row.status === "store_close") {
    if (!handover) return true;
    return isUnpublishedLockout(day, calendar) && !weeklyClosedOn(day, calendar);
  }
  return false;
}

/**
 * A unit can be requested for pick-up on `pickup` and return on `returnDate`
 * when the branch is open on both handover days, every day in between is
 * either free or a shop closed day, and no day is booked or otherwise held.
 *
 * Official `can_start` is ignored: rental819.hk still takes requests after
 * rental819.com's 3–4 month window. Mid-rental `store_close` is allowed so a
 * Wednesday-closed branch can still hire a bike from Tuesday to Thursday.
 */
export function unitAvailable(
  days: AvailDay[],
  pickup: string,
  returnDate: string,
  calendar?: ShopCalendar,
): boolean {
  if (!(pickup < returnDate)) return false;
  const byDay = new Map(days.map((d) => [d.day, d]));
  const range = eachDateInclusive(pickup, returnDate);
  if (!range.length) return false;
  for (const day of range) {
    const handover = day === pickup || day === returnDate;
    if (!unitDayOpen(byDay.get(day), day, handover, calendar)) return false;
  }
  return true;
}
