import { describe, expect, it } from "vitest";
import { firstResource, LastResourceError } from "../domain/resource";
import { createInMemoryRepositories } from "../infrastructure/in-memory-repositories";
import type { TenantContext } from "./ports";
import { makeResources } from "./resources";

const tenant: TenantContext = {
  id: "t1",
  name: "Salón Lúa",
  slug: "salon-lua",
  timeZone: "Europe/Madrid",
  notifyEmail: null,
  panelMaxDaysAhead: 90,
  actor: { userId: "u1", name: "Javi" },
};
const now = new Date("2027-01-01T12:00:00Z");

function setup() {
  const repos = createInMemoryRepositories();
  let n = 0;
  // A second later on every call, so the log keeps its order.
  let tick = now.getTime();
  const service = makeResources({
    ...repos,
    clock: {
      now: () => {
        tick += 1000;
        return new Date(tick);
      },
    },
    ids: { next: () => `id-${++n}` },
  });
  const logged = async () =>
    (await repos.businessActivity.listByTenant("t1", 50))
      .map((e) => `${e.action}: ${e.detail}`)
      .reverse();
  const bookAt = async (resourceId: string, startsAt: string) => {
    const start = new Date(startsAt);
    await repos.bookings.create({
      id: `b-${resourceId}-${startsAt}`,
      tenantId: "t1",
      eventTypeId: "e1",
      resourceId,
      resourceRequested: false,
      contactId: null,
      startsAt: start,
      endsAt: new Date(start.getTime() + 3_600_000),
      status: "confirmed",
      source: "panel",
      attendee: { name: "Ana", email: null, phone: null },
      notes: null,
      internalNote: null,
      attendeeTimeZone: "Europe/Madrid",
      manageToken: "x",
      cancelledAt: null,
      cancelReason: null,
      createdAt: now,
    });
  };
  return { repos, service, logged, bookAt };
}

describe("team and chairs", () => {
  it("starts with the business's first chair and adds more at the end", async () => {
    const { service, logged } = setup();
    expect((await service.list(tenant)).map((r) => r.name)).toEqual([
      "Puesto 1",
    ]);
    await expect(
      service.create(tenant, { name: "  ", kind: "person" }),
    ).rejects.toMatchObject({ fields: { name: "Ponle un nombre" } });
    await expect(
      service.create(tenant, { name: "Lucía", kind: "robot" }),
    ).rejects.toMatchObject({ fields: { kind: "Elige persona o puesto" } });
    const lucia = await service.create(tenant, {
      name: " Lucía   Martín ",
      kind: "person",
    });
    expect(lucia).toMatchObject({ name: "Lucía Martín", position: 1 });
    await service.update(tenant, lucia.id, { name: "Lucía", kind: "person" });
    // No change, no log.
    await service.update(tenant, lucia.id, { name: "Lucía", kind: "person" });
    expect(await logged()).toEqual([
      "resource_created: Lucía Martín",
      "resource_updated: Lucía Martín → Lucía",
    ]);
  });

  it("reorders the active chairs", async () => {
    const { service } = setup();
    await service.list(tenant);
    const b = await service.create(tenant, { name: "B", kind: "station" });
    await service.create(tenant, { name: "C", kind: "station" });
    await service.move(tenant, b.id, -1);
    expect((await service.list(tenant)).map((r) => r.name)).toEqual([
      "B",
      "Puesto 1",
      "C",
    ]);
    // Past the end: nothing happens.
    await service.move(tenant, b.id, -1);
    expect((await service.list(tenant))[0].name).toBe("B");
  });

  it("deletes a chair never used, deactivates one with bookings, keeps the last", async () => {
    const { service, bookAt, logged } = setup();
    await service.list(tenant);
    await expect(service.remove(tenant, tenant.id)).rejects.toBeInstanceOf(
      LastResourceError,
    );
    const spare = await service.create(tenant, {
      name: "Sillón 3",
      kind: "station",
    });
    expect(await service.remove(tenant, spare.id)).toEqual({
      outcome: "deleted",
    });
    const lucia = await service.create(tenant, {
      name: "Lucía",
      kind: "person",
    });
    await bookAt(lucia.id, "2027-01-04T09:00:00Z");
    expect(await service.remove(tenant, lucia.id)).toEqual({
      outcome: "deactivated",
      pending: 1,
    });
    const list = await service.list(tenant);
    expect(list.map((r) => [r.name, r.active, r.used])).toEqual([
      ["Puesto 1", true, false],
      ["Lucía", false, true],
    ]);
    // Now Puesto 1 is the only active one again.
    await expect(service.remove(tenant, tenant.id)).rejects.toBeInstanceOf(
      LastResourceError,
    );
    await service.reactivate(tenant, lucia.id);
    expect((await service.get(tenant, lucia.id)).active).toBe(true);
    expect((await logged()).slice(-4)).toEqual([
      "resource_deleted: Sillón 3",
      "resource_created: Lucía",
      "resource_deactivated: Lucía",
      "resource_reactivated: Lucía",
    ]);
  });

  it("keeps own hours, days off and services, and counts bookings on days off", async () => {
    const { service, repos, bookAt } = setup();
    await service.list(tenant);
    const lucia = await service.create(tenant, {
      name: "Lucía",
      kind: "person",
    });
    await service.setSchedule(tenant, lucia.id, {
      days: [{ weekday: 1, ranges: [{ start: "16:00", end: "20:00" }] }],
    });
    expect((await service.get(tenant, lucia.id)).days?.[1]).toEqual([
      { start: 960, end: 1200 },
    ]);
    await expect(
      service.setSchedule(tenant, lucia.id, {
        days: [{ weekday: 1, ranges: [{ start: "20:00", end: "16:00" }] }],
      }),
    ).rejects.toMatchObject({
      reason: "Cada tramo debe empezar antes de terminar",
    });
    await service.setSchedule(tenant, lucia.id, null);
    expect((await service.get(tenant, lucia.id)).days).toBeNull();

    await bookAt(lucia.id, "2027-08-02T09:00:00Z");
    await bookAt(tenant.id, "2027-08-02T09:00:00Z");
    const { bookings } = await service.addTimeOff(tenant, lucia.id, {
      startsOn: "2027-08-01",
      endsOn: "2027-08-15",
      note: "Vacaciones",
    });
    expect(bookings).toBe(1);
    await expect(
      service.addTimeOff(tenant, lucia.id, { startsOn: "2026-12-01" }),
    ).rejects.toMatchObject({ reason: "Esas fechas ya han pasado" });
    const [off] = (await service.get(tenant, lucia.id)).timeOff;
    expect(off).toMatchObject({ note: "Vacaciones", bookings: 1 });
    await service.removeTimeOff(tenant, off.id);
    expect((await service.get(tenant, lucia.id)).timeOff).toEqual([]);

    // All services ticked: stored as "all", so new ones are included.
    for (const id of ["cut", "colour"])
      await repos.eventTypes.save({
        id,
        tenantId: "t1",
        title: id,
        slug: id,
        description: null,
        price: "10 €",
        durationMinutes: 30,
        locationType: "in_person",
        locationValue: null,
        bufferBeforeMinutes: 0,
        bufferAfterMinutes: 0,
        minNoticeMinutes: 0,
        maxDaysAhead: 30,
        slotIntervalMinutes: null,
        active: true,
        createdAt: now,
      });
    await service.setServices(tenant, lucia.id, ["colour"], ["cut", "colour"]);
    expect((await service.get(tenant, lucia.id)).services).toEqual(["colour"]);
    await service.setServices(
      tenant,
      lucia.id,
      ["cut", "colour"],
      ["cut", "colour"],
    );
    expect((await service.get(tenant, lucia.id)).services).toEqual([]);
  });

  it("does not touch another business's chairs", async () => {
    const { service, repos } = setup();
    await repos.resources.create(firstResource("t2", now));
    const other = { ...tenant, id: "t2" };
    const lucia = await service.create(other, {
      name: "Lucía",
      kind: "person",
    });
    await expect(service.get(tenant, lucia.id)).rejects.toThrow();
    await expect(
      service.update(tenant, lucia.id, { name: "X", kind: "person" }),
    ).rejects.toThrow();
    await expect(service.remove(tenant, lucia.id)).rejects.toThrow();
    expect((await service.get(other, lucia.id)).name).toBe("Lucía");
  });
});
