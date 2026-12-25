import { parseSchedule, type WeeklySchedule } from "../domain/availability";
import type { BusinessAction } from "../domain/business-activity";
import {
  firstResource,
  LastResourceError,
  parseResourceInput,
  parseTimeOff,
  type Resource,
  type ResourceInput,
  ResourceNotFoundError,
  type ResourceTimeOff,
} from "../domain/resource";
import { addDays, zonedParts, zonedToUtc } from "../domain/time";
import type {
  BookingRepository,
  BusinessActivityRepository,
  Clock,
  IdGenerator,
  ResourceRepository,
  TenantContext,
} from "./ports";

/**
 * The tenant's resources, by position. A business that has none yet (just
 * created) gets its first one: same id as the business, so two at once
 * leave one.
 */
export async function ensureResources(
  resources: ResourceRepository,
  tenantId: string,
  now: Date,
): Promise<Resource[]> {
  const list = await resources.list(tenantId);
  if (list.length > 0) return list;
  await resources.create(firstResource(tenantId, now));
  return resources.list(tenantId);
}

/** A resource as the panel shows it. */
export interface ResourceView extends Resource {
  /** Its own week, or null when it follows the business's. */
  readonly days: WeeklySchedule["days"] | null;
  /** The services it does. Empty: all of them. */
  readonly services: readonly string[];
  /** Days off from today on, each with its bookings (they are kept). */
  readonly timeOff: readonly (ResourceTimeOff & { bookings: number })[];
  /** Upcoming confirmed bookings. */
  readonly pending: number;
  /** It ever had a booking: removing it deactivates it instead of deleting. */
  readonly used: boolean;
}

export interface ScheduleDaysInput {
  days: { weekday: number; ranges: { start: string; end: string }[] }[];
}

export function makeResources(deps: {
  resources: ResourceRepository;
  bookings: BookingRepository;
  businessActivity: BusinessActivityRepository;
  clock: Clock;
  ids: IdGenerator;
}) {
  const { resources, bookings, clock, ids } = deps;

  const log = (tenant: TenantContext, action: BusinessAction, detail: string) =>
    deps.businessActivity.record({
      id: ids.next(),
      tenantId: tenant.id,
      actor: tenant.actor ?? null,
      action,
      detail,
      createdAt: clock.now(),
    });

  const listOf = (tenant: TenantContext) =>
    ensureResources(resources, tenant.id, clock.now());

  async function find(tenant: TenantContext, id: string) {
    const found = (await listOf(tenant)).find((r) => r.id === id);
    if (!found) throw new ResourceNotFoundError();
    return found;
  }

  /** Confirmed bookings of the resource on the days of the period. */
  async function bookingsOn(
    tenant: TenantContext,
    period: Pick<ResourceTimeOff, "resourceId" | "startsOn" | "endsOn">,
  ) {
    const from = zonedToUtc(period.startsOn, 0, tenant.timeZone);
    const to = zonedToUtc(addDays(period.endsOn, 1), 0, tenant.timeZone);
    if (!from || !to) return 0;
    const busy = await bookings.listBusy(tenant.id, from, to);
    return busy.filter((b) => b.resourceId === period.resourceId).length;
  }

  return {
    /** All resources, active first, with their hours, services and days off. */
    async list(tenant: TenantContext): Promise<ResourceView[]> {
      const now = clock.now();
      const today = zonedParts(now, tenant.timeZone).date;
      const [list, schedules, links, timeOff, inUse] = await Promise.all([
        listOf(tenant),
        resources.listSchedules(tenant.id),
        resources.listServiceLinks(tenant.id),
        resources.listTimeOff(tenant.id, today),
        bookings.resourcesInUse(tenant.id),
      ]);
      const views = await Promise.all(
        list.map(async (resource) => ({
          ...resource,
          days:
            schedules.find((s) => s.resourceId === resource.id)?.days ?? null,
          services: links
            .filter((l) => l.resourceId === resource.id)
            .map((l) => l.eventTypeId),
          timeOff: await Promise.all(
            timeOff
              .filter((t) => t.resourceId === resource.id)
              .map(async (t) => ({
                ...t,
                bookings: await bookingsOn(tenant, t),
              })),
          ),
          used: inUse.includes(resource.id),
          pending: await bookings.countPendingByResource(
            tenant.id,
            resource.id,
            now,
          ),
        })),
      );
      // Active ones first; inside each group, the business's order.
      return views.sort((a, b) => Number(b.active) - Number(a.active));
    },

    async get(tenant: TenantContext, id: string): Promise<ResourceView> {
      const found = (await this.list(tenant)).find((r) => r.id === id);
      if (!found) throw new ResourceNotFoundError();
      return found;
    },

    async create(
      tenant: TenantContext,
      input: ResourceInput,
    ): Promise<Resource> {
      const { name, kind } = parseResourceInput(input);
      const list = await listOf(tenant);
      const resource: Resource = {
        id: ids.next(),
        tenantId: tenant.id,
        name,
        kind,
        position: Math.max(-1, ...list.map((r) => r.position)) + 1,
        active: true,
        createdAt: clock.now(),
      };
      await resources.create(resource);
      await log(tenant, "resource_created", name);
      return resource;
    },

    async update(
      tenant: TenantContext,
      id: string,
      input: ResourceInput,
    ): Promise<Resource> {
      const current = await find(tenant, id);
      const { name, kind } = parseResourceInput(input);
      if (name === current.name && kind === current.kind) return current;
      const updated = { ...current, name, kind };
      await resources.update(updated);
      await log(
        tenant,
        "resource_updated",
        name === current.name ? name : `${current.name} → ${name}`,
      );
      return updated;
    },

    /** Moves it one place up (-1) or down (+1) among the active ones. */
    async move(tenant: TenantContext, id: string, step: -1 | 1) {
      const active = (await listOf(tenant)).filter((r) => r.active);
      const index = active.findIndex((r) => r.id === id);
      const other = active[index + step];
      if (index < 0 || !other) return;
      const order = [...active];
      [order[index], order[index + step]] = [other, active[index]];
      // Positions 0, 1, 2… in the new order: no ties left behind.
      await Promise.all(
        order.map((r, position) =>
          r.position === position ? null : resources.update({ ...r, position }),
        ),
      );
    },

    /**
     * Never used: deleted. With bookings: deactivated, so it takes no new
     * ones and its bookings stay. The last active resource stays.
     */
    async remove(
      tenant: TenantContext,
      id: string,
    ): Promise<
      { outcome: "deleted" } | { outcome: "deactivated"; pending: number }
    > {
      const list = await listOf(tenant);
      const current = list.find((r) => r.id === id);
      if (!current) throw new ResourceNotFoundError();
      if (current.active && list.filter((r) => r.active).length === 1)
        throw new LastResourceError();
      if (await resources.delete(tenant.id, id)) {
        await log(tenant, "resource_deleted", current.name);
        return { outcome: "deleted" };
      }
      if (current.active) {
        await resources.update({ ...current, active: false });
        await log(tenant, "resource_deactivated", current.name);
      }
      return {
        outcome: "deactivated",
        pending: await bookings.countPendingByResource(
          tenant.id,
          id,
          clock.now(),
        ),
      };
    },

    async reactivate(tenant: TenantContext, id: string) {
      const current = await find(tenant, id);
      if (current.active) return;
      const list = await listOf(tenant);
      await resources.update({
        ...current,
        active: true,
        position: Math.max(-1, ...list.map((r) => r.position)) + 1,
      });
      await log(tenant, "resource_reactivated", current.name);
    },

    /** Its own week (inside the business's), or null for the business's. */
    async setSchedule(
      tenant: TenantContext,
      id: string,
      input: ScheduleDaysInput | null,
    ) {
      await find(tenant, id);
      const days = input
        ? parseSchedule({ timeZone: tenant.timeZone, days: input.days }).days
        : null;
      await resources.saveSchedule(tenant.id, id, days);
    },

    /** Whole days off. Bookings already on them stay: returns how many. */
    async addTimeOff(
      tenant: TenantContext,
      id: string,
      input: { startsOn: string; endsOn?: string; note?: string },
    ) {
      await find(tenant, id);
      const today = zonedParts(clock.now(), tenant.timeZone).date;
      const timeOff: ResourceTimeOff = {
        id: ids.next(),
        tenantId: tenant.id,
        resourceId: id,
        ...parseTimeOff(input, today),
        createdAt: clock.now(),
      };
      await resources.addTimeOff(timeOff);
      return { timeOff, bookings: await bookingsOn(tenant, timeOff) };
    },

    async removeTimeOff(tenant: TenantContext, id: string) {
      await resources.deleteTimeOff(tenant.id, id);
    },

    /** The services it does; none (or all) means every service. */
    async setServices(
      tenant: TenantContext,
      id: string,
      eventTypeIds: readonly string[],
      allIds: readonly string[],
    ) {
      await find(tenant, id);
      const every = allIds.every((e) => eventTypeIds.includes(e));
      await resources.setServices(tenant.id, id, every ? [] : eventTypeIds);
    },
  };
}
