// Domain: pure TypeScript. Time zone math with the platform's Intl API only.

/** Calendar date without time zone, as "YYYY-MM-DD". */
export type LocalDate = string;

/** 0 = Sunday ... 6 = Saturday, as Date#getDay. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const MINUTES_PER_DAY = 24 * 60;
export const MS_PER_MINUTE = 60_000;

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let value = formatters.get(timeZone);
  if (!value) {
    value = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, value);
  }
  return value;
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone) return false;
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

export function isLocalDate(value: string): value is LocalDate {
  const match = LOCAL_DATE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function parseLocalDate(date: LocalDate): [number, number, number] {
  const match = LOCAL_DATE.exec(date);
  if (!match) throw new Error(`Invalid local date: ${date}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function wallClock(instant: Date, timeZone: string) {
  const parts: Record<string, number> = {};
  for (const part of formatter(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return parts as {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
  };
}

/** Offset of the zone from UTC at that instant, in ms (Madrid in winter: +3_600_000). */
function offsetMs(instant: Date, timeZone: string): number {
  const p = wallClock(instant, timeZone);
  const asUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    p.hour,
    p.minute,
    p.second,
  );
  return asUtc - (instant.getTime() - instant.getUTCMilliseconds());
}

export interface ZonedParts {
  date: LocalDate;
  /** Minutes since local midnight. */
  minutes: number;
  weekday: Weekday;
}

/** What a wall clock in that time zone shows at the instant. */
export function zonedParts(instant: Date, timeZone: string): ZonedParts {
  const p = wallClock(instant, timeZone);
  const date = formatLocalDate(p.year, p.month, p.day);
  return { date, minutes: p.hour * 60 + p.minute, weekday: weekdayOf(date) };
}

/**
 * The instant when the wall clock in the zone shows `date` + `minutes`.
 * For times skipped by a DST change it returns null.
 */
export function zonedToUtc(
  date: LocalDate,
  minutes: number,
  timeZone: string,
): Date | null {
  const [y, m, d] = parseLocalDate(date);
  const naive = Date.UTC(y, m - 1, d, 0, minutes);
  const first = offsetMs(new Date(naive), timeZone);
  let result = naive - first;
  const second = offsetMs(new Date(result), timeZone);
  if (second !== first) result = naive - second;
  const check = zonedParts(new Date(result), timeZone);
  const expected = zonedParts(new Date(naive), "UTC");
  if (check.date !== expected.date || check.minutes !== expected.minutes) {
    return null;
  }
  return new Date(result);
}

function formatLocalDate(y: number, m: number, d: number): LocalDate {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const [y, m, d] = parseLocalDate(date);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return formatLocalDate(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
  );
}

/** First instant of a local date (or the first valid minute if midnight is skipped). */
export function startOfDay(date: LocalDate, timeZone: string): Date {
  for (let minute = 0; minute < 180; minute += 30) {
    const instant = zonedToUtc(date, minute, timeZone);
    if (instant) return instant;
  }
  throw new Error(`No valid start of day for ${date} in ${timeZone}`);
}

export function weekdayOf(date: LocalDate): Weekday {
  const [y, m, d] = parseLocalDate(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() as Weekday;
}

/** Inclusive list of dates from `from` to `to`. */
export function eachDate(from: LocalDate, to: LocalDate): LocalDate[] {
  const dates: LocalDate[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) dates.push(date);
  return dates;
}

/** "09:30" -> 570. Accepts "24:00" as end of day. */
export function parseTime(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59 || hours > 24 || (hours === 24 && minutes > 0)) return null;
  return hours * 60 + minutes;
}

/** 570 -> "09:30". */
export function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
