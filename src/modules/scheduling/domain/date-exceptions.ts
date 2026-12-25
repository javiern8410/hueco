// Domain: pure TypeScript. Days that do not follow the weekly hours: closed
// (holidays, a day off) or with other hours (Christmas Eve, a late opening).

import {
  InvalidScheduleError,
  type TimeRange,
  validateSchedule,
  type WeeklySchedule,
} from "./availability";
import { intersectRanges, type ResourceLimits } from "./resource";
import { addDays, isLocalDate, type LocalDate, parseTime } from "./time";

export interface DateException {
  readonly id: string;
  readonly tenantId: string;
  /** First and last local day, both included. */
  readonly startsOn: LocalDate;
  readonly endsOn: LocalDate;
  /** Opening ranges on those days. Empty: closed. */
  readonly ranges: readonly TimeRange[];
  /** "Vacaciones", "Festivo local"… Shown to the team only. */
  readonly note: string | null;
  readonly createdAt: Date;
}

/**
 * The weekly hours plus the days that change them and, for one resource, what
 * narrows them (its own week and days off).
 */
export type ScheduleWithExceptions = WeeklySchedule & {
  readonly exceptions?: readonly DateException[];
  readonly resource?: ResourceLimits;
};

export const MAX_EXCEPTION_DAYS = 366;
export const MAX_NOTE_LENGTH = 80;

export interface DateExceptionInput {
  startsOn: string;
  endsOn?: string;
  /** "HH:MM" strings; none = closed. */
  ranges: { start: string; end: string }[];
  note?: string;
}

export class DateExceptionOverlapError extends Error {
  constructor() {
    super("Those days already have their own hours");
    this.name = "DateExceptionOverlapError";
  }
}

export class DateExceptionNotFoundError extends Error {
  constructor() {
    super("Date exception not found");
    this.name = "DateExceptionNotFoundError";
  }
}

/** Checks the dates and hours; throws InvalidScheduleError with a reason. */
export function parseDateException(
  input: DateExceptionInput,
  today: LocalDate,
): Pick<DateException, "startsOn" | "endsOn" | "ranges" | "note"> {
  const startsOn = input.startsOn.trim();
  const endsOn = (input.endsOn ?? "").trim() || startsOn;
  if (!isLocalDate(startsOn) || !isLocalDate(endsOn))
    throw new InvalidScheduleError("Fecha no válida");
  if (endsOn < startsOn)
    throw new InvalidScheduleError("La fecha final va antes de la inicial");
  if (endsOn < today)
    throw new InvalidScheduleError("Esas fechas ya han pasado");
  if (addDays(startsOn, MAX_EXCEPTION_DAYS - 1) < endsOn)
    throw new InvalidScheduleError("Como mucho un año seguido");
  const ranges: TimeRange[] = input.ranges.map((range) => {
    const start = parseTime(range.start);
    const end = parseTime(range.end);
    if (start === null || end === null)
      throw new InvalidScheduleError("Hora no válida");
    return { start, end };
  });
  // Same rules as a weekday: ranges in order, inside the day, no overlaps.
  const [checked] = validateSchedule({
    timeZone: "UTC",
    days: [ranges, [], [], [], [], [], []],
  }).days;
  const note = input.note?.trim().slice(0, MAX_NOTE_LENGTH) || null;
  return { startsOn, endsOn, ranges: checked, note };
}

/** True when the two periods share at least one day. */
export function overlaps(
  a: Pick<DateException, "startsOn" | "endsOn">,
  b: Pick<DateException, "startsOn" | "endsOn">,
): boolean {
  return a.startsOn <= b.endsOn && b.startsOn <= a.endsOn;
}

/**
 * Opening ranges of a local date: its exception if it has one, else the week.
 * For a resource, only the part inside its own week, and none on its days off.
 */
export function rangesOn(
  schedule: ScheduleWithExceptions,
  date: LocalDate,
): readonly TimeRange[] {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const exception = schedule.exceptions?.find(
    (e) => e.startsOn <= date && date <= e.endsOn,
  );
  const open = exception ? exception.ranges : (schedule.days[weekday] ?? []);
  const resource = schedule.resource;
  if (!resource) return open;
  if (resource.timeOff.some((t) => t.startsOn <= date && date <= t.endsOn))
    return [];
  return resource.days
    ? intersectRanges(open, resource.days[weekday] ?? [])
    : open;
}
