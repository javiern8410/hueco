import {
  defaultSchedule,
  parseSchedule,
  type ScheduleInput,
  type WeeklySchedule,
} from "../domain/availability";
import type { ScheduleRepository, TenantContext } from "./ports";

export function makeAvailability(deps: { schedules: ScheduleRepository }) {
  const { schedules } = deps;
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
  };
}
