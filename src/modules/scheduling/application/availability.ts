import {
  defaultSchedule,
  parseSchedule,
  type ScheduleInput,
  type WeeklySchedule,
} from "../domain/availability";
import {
  type DateException,
  type DateExceptionInput,
  DateExceptionNotFoundError,
  parseDateException,
  type ScheduleWithExceptions,
} from "../domain/date-exceptions";
import { addDays, zonedParts, zonedToUtc } from "../domain/time";
import type {
  BookingRepository,
  Clock,
  IdGenerator,
  ScheduleRepository,
  TenantContext,
} from "./ports";

/** The weekly hours plus the closed days from yesterday on (any time zone). */
export async function loadSchedule(
  schedules: ScheduleRepository,
  tenant: TenantContext,
  now: Date,
): Promise<ScheduleWithExceptions> {
  const yesterday = addDays(zonedParts(now, tenant.timeZone).date, -1);
  const [weekly, exceptions] = await Promise.all([
    schedules.find(tenant.id),
    schedules.listExceptions(tenant.id, yesterday),
  ]);
  return { ...(weekly ?? defaultSchedule(tenant.timeZone)), exceptions };
}

export function makeAvailability(deps: {
  schedules: ScheduleRepository;
  bookings: BookingRepository;
  clock: Clock;
  ids: IdGenerator;
}) {
  const { schedules, bookings, clock, ids } = deps;

  /**
   * Confirmed bookings on the days of a period outside its hours (all of
   * them when it closes): the period does not cancel them.
   */
  async function bookingsIn(
    tenant: TenantContext,
    period: Pick<DateException, "startsOn" | "endsOn" | "ranges">,
  ) {
    const from = zonedToUtc(period.startsOn, 0, tenant.timeZone);
    const to = zonedToUtc(addDays(period.endsOn, 1), 0, tenant.timeZone);
    if (!from || !to) return 0;
    const busy = await bookings.listBusy(tenant.id, from, to);
    return busy.filter((b) => {
      const start = zonedParts(b.start, tenant.timeZone);
      const end = zonedParts(b.end, tenant.timeZone);
      const fits =
        start.date === end.date &&
        period.ranges.some(
          (r) => start.minutes >= r.start && end.minutes <= r.end,
        );
      return !fits;
    }).length;
  }

  return {
    async get(tenant: TenantContext): Promise<WeeklySchedule> {
      return (
        (await schedules.find(tenant.id)) ?? defaultSchedule(tenant.timeZone)
      );
    },
    async save(
      tenantId: string,
      input: ScheduleInput,
    ): Promise<WeeklySchedule> {
      const schedule = parseSchedule(input);
      await schedules.save(tenantId, schedule);
      return schedule;
    },

    /** Closed days and special hours from today on, with their bookings. */
    async exceptions(tenant: TenantContext) {
      const today = zonedParts(clock.now(), tenant.timeZone).date;
      const list = await schedules.listExceptions(tenant.id, today);
      return Promise.all(
        list.map(async (exception) => ({
          ...exception,
          bookings: await bookingsIn(tenant, exception),
        })),
      );
    },

    /**
     * Closes days or gives them other hours. Bookings already on those days
     * stay: returns how many, so the team can move or cancel them.
     */
    async addException(tenant: TenantContext, input: DateExceptionInput) {
      const today = zonedParts(clock.now(), tenant.timeZone).date;
      const exception: DateException = {
        id: ids.next(),
        tenantId: tenant.id,
        ...parseDateException(input, today),
        createdAt: clock.now(),
      };
      await schedules.addException(exception);
      return { exception, bookings: await bookingsIn(tenant, exception) };
    },

    async removeException(tenantId: string, id: string) {
      if (!(await schedules.deleteException(tenantId, id)))
        throw new DateExceptionNotFoundError();
    },
  };
}
