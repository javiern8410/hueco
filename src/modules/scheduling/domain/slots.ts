// Domain: pure TypeScript. The slot engine: which start times can be booked.
import { rangesOn, type ScheduleWithExceptions } from "./date-exceptions";
import {
  addDays,
  eachDate,
  MS_PER_MINUTE,
  zonedParts,
  zonedToUtc,
} from "./time";

export interface SlotRules {
  readonly durationMinutes: number;
  readonly slotIntervalMinutes: number | null;
  readonly bufferBeforeMinutes: number;
  readonly bufferAfterMinutes: number;
  readonly minNoticeMinutes: number;
  readonly maxDaysAhead: number;
}

/** Time already taken (confirmed bookings). End exclusive. */
export interface BusyInterval {
  readonly start: Date;
  readonly end: Date;
}

export interface SlotQuery {
  readonly schedule: ScheduleWithExceptions;
  readonly rules: SlotRules;
  readonly busy: readonly BusyInterval[];
  /** Window to search, end exclusive. */
  readonly from: Date;
  readonly to: Date;
  readonly now: Date;
}

const DAY_MS = 24 * 60 * MS_PER_MINUTE;

/**
 * Start instants (UTC) that can be booked in the window, sorted.
 * A slot must fit inside one opening range of its day (the weekly hours, or
 * the day's own hours when it has them), respect minimum notice and the
 * booking horizon, and its buffered block must not overlap a busy interval.
 */
export function computeSlots(query: SlotQuery): Date[] {
  const { schedule, rules, busy, now } = query;
  const tz = schedule.timeZone;
  const earliest = now.getTime() + rules.minNoticeMinutes * MS_PER_MINUTE;
  const latest = now.getTime() + rules.maxDaysAhead * DAY_MS;
  const from = Math.max(query.from.getTime(), earliest);
  const to = Math.min(query.to.getTime(), latest);
  if (from >= to) return [];

  const step = rules.slotIntervalMinutes ?? rules.durationMinutes;
  const duration = rules.durationMinutes * MS_PER_MINUTE;
  const before = rules.bufferBeforeMinutes * MS_PER_MINUTE;
  const after = rules.bufferAfterMinutes * MS_PER_MINUTE;

  // One extra day on each side covers zones far from UTC.
  const firstDate = addDays(zonedParts(new Date(from), tz).date, -1);
  const lastDate = addDays(zonedParts(new Date(to), tz).date, 1);

  const slots: Date[] = [];
  for (const date of eachDate(firstDate, lastDate)) {
    for (const range of rangesOn(schedule, date)) {
      for (
        let minute = range.start;
        minute + rules.durationMinutes <= range.end;
        minute += step
      ) {
        const start = zonedToUtc(date, minute, tz);
        if (!start) continue;
        const startMs = start.getTime();
        if (startMs < from || startMs >= to) continue;
        const blockStart = startMs - before;
        const blockEnd = startMs + duration + after;
        const taken = busy.some(
          (interval) =>
            interval.start.getTime() < blockEnd &&
            interval.end.getTime() > blockStart,
        );
        if (!taken) slots.push(start);
      }
    }
  }
  return slots.sort((a, b) => a.getTime() - b.getTime());
}

/** True when `start` is one of the bookable slots right now. */
export function isSlotAvailable(
  query: Omit<SlotQuery, "from" | "to">,
  start: Date,
): boolean {
  const slots = computeSlots({
    ...query,
    from: start,
    to: new Date(start.getTime() + MS_PER_MINUTE),
  });
  return slots.some((slot) => slot.getTime() === start.getTime());
}

/** Groups slots by the date a viewer in `timeZone` sees. */
export function groupSlotsByDate(
  slots: readonly Date[],
  timeZone: string,
): Map<string, Date[]> {
  const groups = new Map<string, Date[]>();
  for (const slot of slots) {
    const { date } = zonedParts(slot, timeZone);
    const list = groups.get(date) ?? [];
    list.push(slot);
    groups.set(date, list);
  }
  return groups;
}
