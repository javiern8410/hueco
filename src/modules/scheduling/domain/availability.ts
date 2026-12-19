// Domain: pure TypeScript. Weekly opening hours of a tenant.
import {
  isValidTimeZone,
  MINUTES_PER_DAY,
  parseTime,
  type Weekday,
} from "./time";

/** Minutes since local midnight, end exclusive. */
export interface TimeRange {
  readonly start: number;
  readonly end: number;
}

export interface WeeklySchedule {
  readonly timeZone: string;
  /** Index = weekday (0 Sunday). Empty array = closed. */
  readonly days: readonly (readonly TimeRange[])[];
}

export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export class InvalidScheduleError extends Error {
  constructor(readonly reason: string) {
    super(`Invalid schedule: ${reason}`);
    this.name = "InvalidScheduleError";
  }
}

/** Monday to Friday, 9:00-14:00 and 16:00-19:00: the usual split shift in Spain. */
export function defaultSchedule(timeZone: string): WeeklySchedule {
  const weekday: TimeRange[] = [
    { start: 9 * 60, end: 14 * 60 },
    { start: 16 * 60, end: 19 * 60 },
  ];
  return {
    timeZone,
    days: [[], weekday, weekday, weekday, weekday, weekday, []],
  };
}

export interface ScheduleInput {
  timeZone: string;
  /** Per weekday, ranges as "HH:MM" strings. */
  days: { weekday: number; ranges: { start: string; end: string }[] }[];
}

export function parseSchedule(input: ScheduleInput): WeeklySchedule {
  if (!isValidTimeZone(input.timeZone)) {
    throw new InvalidScheduleError("Zona horaria no válida");
  }
  const days: TimeRange[][] = [[], [], [], [], [], [], []];
  for (const day of input.days) {
    if (!Number.isInteger(day.weekday) || day.weekday < 0 || day.weekday > 6) {
      throw new InvalidScheduleError("Día de la semana no válido");
    }
    for (const range of day.ranges) {
      const start = parseTime(range.start);
      const end = parseTime(range.end);
      if (start === null || end === null) {
        throw new InvalidScheduleError("Hora no válida");
      }
      days[day.weekday].push({ start, end });
    }
  }
  return validateSchedule({ timeZone: input.timeZone, days });
}

export function validateSchedule(schedule: WeeklySchedule): WeeklySchedule {
  if (!isValidTimeZone(schedule.timeZone)) {
    throw new InvalidScheduleError("Zona horaria no válida");
  }
  if (schedule.days.length !== 7) {
    throw new InvalidScheduleError("Faltan días de la semana");
  }
  const days = schedule.days.map((ranges) => {
    const sorted = [...ranges].sort((a, b) => a.start - b.start);
    sorted.forEach((range, index) => {
      if (
        !Number.isInteger(range.start) ||
        !Number.isInteger(range.end) ||
        range.start < 0 ||
        range.end > MINUTES_PER_DAY ||
        range.start >= range.end
      ) {
        throw new InvalidScheduleError(
          "Cada tramo debe empezar antes de terminar",
        );
      }
      const previous = sorted[index - 1];
      if (previous && previous.end > range.start) {
        throw new InvalidScheduleError("Hay tramos que se solapan");
      }
    });
    return sorted;
  });
  return { timeZone: schedule.timeZone, days };
}
