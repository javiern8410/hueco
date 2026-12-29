import { describe, expect, it } from "vitest";
import { defaultSchedule } from "../domain/availability";
import type { BlockedRecord } from "../domain/blocking";
import {
  type Booking,
  BookingStateError,
  SlotUnavailableError,
} from "../domain/booking";
import {
  type Contact,
  ContactEmailTakenError,
  ERASED_NAME,
  NO_CONSENT,
} from "../domain/contact";
import { DateExceptionOverlapError } from "../domain/date-exceptions";
import type { EventType } from "../domain/event-type";
import { firstResource, type Resource } from "../domain/resource";
import type {
  ActivityRepository,
  BlockedDataRepository,
  BookingRepository,
  BusinessActivityRepository,
  ConsentRepository,
  ContactRepository,
  EventTypeRepository,
  ResourceRepository,
  ScheduleRepository,
} from "./ports";

export interface SchedulingRepositories {
  eventTypes: EventTypeRepository;
  schedules: ScheduleRepository;
  resources: ResourceRepository;
  bookings: BookingRepository;
  contacts: ContactRepository;
  activity: ActivityRepository;
  businessActivity: BusinessActivityRepository;
  consents: ConsentRepository;
  blocked: BlockedDataRepository;
  /** Creates a tenant the adapters accept and returns its id. */
  createTenant(): Promise<string>;
}

/**
 * Behaviour every scheduling adapter must honour, tenant isolation included.
 * A new database engine is accepted when its adapters pass this contract.
 */
export function schedulingRepositoriesContract(
  name: string,
  setup: () => Promise<SchedulingRepositories>,
) {
  const id = () => crypto.randomUUID();
  const at = (iso: string) => new Date(iso);

  /** A tenant with its first resource (same id), as the app leaves it. */
  const tenantIn = async (repos: SchedulingRepositories) => {
    const tenantId = await repos.createTenant();
    await repos.resources.create(
      firstResource(tenantId, at("2026-12-01T10:00:00Z")),
    );
    return tenantId;
  };

  const resource = (
    tenantId: string,
    overrides: Partial<Resource> = {},
  ): Resource => ({
    id: id(),
    tenantId,
    name: "Lucía",
    kind: "person",
    position: 1,
    active: true,
    createdAt: at("2026-12-02T10:00:00Z"),
    ...overrides,
  });

  const sealed = (
    tenantId: string,
    destroyAt = "2029-12-01",
  ): BlockedRecord => ({
    id: id(),
    tenantId,
    reason: "erasure",
    payload: "sealed",
    blockedAt: at("2026-12-01T10:00:00Z"),
    destroyAt: at(`${destroyAt}T10:00:00Z`),
  });

  const eventType = (
    tenantId: string,
    overrides: Partial<EventType> = {},
  ): EventType => ({
    id: id(),
    tenantId,
    title: "Primera visita",
    slug: `visita-${id().slice(0, 8)}`,
    description: null,
    price: "30 €",
    durationMinutes: 30,
    locationType: "in_person",
    locationValue: "Calle Mayor 1",
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 0,
    minNoticeMinutes: 60,
    maxDaysAhead: 30,
    slotIntervalMinutes: null,
    active: true,
    createdAt: at("2026-12-01T10:00:00Z"),
    ...overrides,
  });

  const booking = (
    tenantId: string,
    eventTypeId: string,
    contactId: string | null,
    startsAt: string,
    endsAt: string,
    overrides: Partial<Booking> = {},
  ): Booking => ({
    id: id(),
    tenantId,
    eventTypeId,
    resourceId: tenantId,
    resourceRequested: false,
    contactId,
    startsAt: at(startsAt),
    endsAt: at(endsAt),
    status: "confirmed",
    source: "online",
    attendee: { name: "Ana", email: "ana@example.com", phone: null },
    notes: null,
    internalNote: null,
    attendeeTimeZone: "Europe/Madrid",
    manageToken: id(),
    cancelledAt: null,
    cancelReason: null,
    createdAt: at("2026-12-01T10:00:00Z"),
    ...overrides,
  });

  describe(`Scheduling repositories contract: ${name}`, () => {
    it("keeps the business log per tenant and deletes old entries", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      const other = await tenantIn(repos);
      const log = (tenantId: string, iso: string, actor: boolean) =>
        repos.businessActivity.record({
          id: id(),
          tenantId,
          actor: actor ? { userId: "", name: "Javi" } : null,
          action: "client_erased",
          detail: iso,
          createdAt: at(iso),
        });
      await log(tenant, "2020-01-01T10:00:00Z", true);
      await log(tenant, "2026-12-01T10:00:00Z", false);
      await log(tenant, "2026-12-02T10:00:00Z", true);
      await log(other, "2026-12-03T10:00:00Z", true);

      const entries = await repos.businessActivity.listByTenant(tenant, 10);
      expect(entries.map((e) => e.detail)).toEqual([
        "2026-12-02T10:00:00Z",
        "2026-12-01T10:00:00Z",
        "2020-01-01T10:00:00Z",
      ]);
      expect(entries[0].actor?.name).toBe("Javi");
      expect(entries[1].actor).toBeNull();
      expect(
        (await repos.businessActivity.listByTenant(tenant, 1)).length,
      ).toBe(1);

      expect(
        await repos.businessActivity.deleteBefore(at("2021-01-01T00:00:00Z")),
      ).toBeGreaterThanOrEqual(1);
      expect(
        (await repos.businessActivity.listByTenant(tenant, 10)).map(
          (e) => e.detail,
        ),
      ).toEqual(["2026-12-02T10:00:00Z", "2026-12-01T10:00:00Z"]);
      expect(await repos.businessActivity.listByTenant(other, 10)).toHaveLength(
        1,
      );
    });

    it("saves, finds and updates event types inside their tenant only", async () => {
      const repos = await setup();
      const tenantA = await tenantIn(repos);
      const tenantB = await tenantIn(repos);
      const value = eventType(tenantA);
      await repos.eventTypes.save(value);

      expect(await repos.eventTypes.findById(tenantA, value.id)).toEqual(value);
      expect(await repos.eventTypes.findBySlug(tenantA, value.slug)).toEqual(
        value,
      );
      expect(await repos.eventTypes.findById(tenantB, value.id)).toBeNull();
      expect(await repos.eventTypes.listByTenant(tenantB)).toEqual([]);
      expect(await repos.eventTypes.slugTaken(tenantA, value.slug)).toBe(true);
      expect(
        await repos.eventTypes.slugTaken(tenantA, value.slug, value.id),
      ).toBe(false);
      expect(await repos.eventTypes.slugTaken(tenantB, value.slug)).toBe(false);

      const updated = { ...value, title: "Revisión", durationMinutes: 45 };
      await repos.eventTypes.save(updated);
      expect(await repos.eventTypes.listByTenant(tenantA)).toEqual([updated]);
    });

    it("keeps one service per address in a business, not across businesses", async () => {
      const repos = await setup();
      const tenantA = await tenantIn(repos);
      const tenantB = await tenantIn(repos);
      const value = eventType(tenantA);
      await repos.eventTypes.save(value);

      await expect(
        repos.eventTypes.save(eventType(tenantA, { slug: value.slug })),
      ).rejects.toThrow();
      await expect(
        repos.eventTypes.save(eventType(tenantB, { slug: value.slug })),
      ).resolves.toBeUndefined();
      expect(await repos.eventTypes.listByTenant(tenantA)).toEqual([value]);
    });

    it("deletes unused event types and archives used ones", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      const unused = eventType(tenant);
      const used = eventType(tenant);
      await repos.eventTypes.save(unused);
      await repos.eventTypes.save(used);
      await repos.bookings.create(
        booking(
          tenant,
          used.id,
          null,
          "2027-01-04T09:00:00Z",
          "2027-01-04T09:30:00Z",
        ),
      );

      await repos.eventTypes.delete(tenant, unused.id);
      await repos.eventTypes.delete(tenant, used.id);
      expect(await repos.eventTypes.findById(tenant, unused.id)).toBeNull();
      expect((await repos.eventTypes.findById(tenant, used.id))?.active).toBe(
        false,
      );
    });

    it("keeps closed days per tenant, never two on the same day", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      const other = await tenantIn(repos);
      const period = (
        tenantId: string,
        startsOn: string,
        endsOn: string,
        ranges: { start: number; end: number }[] = [],
      ) => ({
        id: id(),
        tenantId,
        startsOn,
        endsOn,
        ranges,
        note: null,
        createdAt: at("2026-12-01T10:00:00Z"),
      });
      const summer = period(tenant, "2027-08-01", "2027-08-15");
      const eve = period(tenant, "2027-12-24", "2027-12-24", [
        { start: 540, end: 840 },
      ]);
      const old = period(tenant, "2026-01-01", "2026-01-06");
      await repos.schedules.addException(eve);
      await repos.schedules.addException(summer);
      await repos.schedules.addException(old);
      // Another business can close the same days.
      await repos.schedules.addException(
        period(other, "2027-08-10", "2027-08-12"),
      );
      await expect(
        repos.schedules.addException(
          period(tenant, "2027-08-15", "2027-08-16"),
        ),
      ).rejects.toBeInstanceOf(DateExceptionOverlapError);

      const listed = await repos.schedules.listExceptions(tenant, "2027-01-01");
      expect(listed.map((e) => e.startsOn)).toEqual([
        "2027-08-01",
        "2027-12-24",
      ]);
      expect(listed[1]).toMatchObject({
        endsOn: "2027-12-24",
        ranges: [{ start: 540, end: 840 }],
        note: null,
      });
      expect(
        (await repos.schedules.listExceptions(tenant, "2027-08-15")).length,
      ).toBe(2);

      expect(await repos.schedules.deleteException(other, summer.id)).toBe(
        false,
      );
      expect(await repos.schedules.deleteException(tenant, summer.id)).toBe(
        true,
      );
      expect(
        (await repos.schedules.listExceptions(other, "2027-01-01")).length,
      ).toBe(1);
      expect(
        (await repos.schedules.listExceptions(tenant, "2027-01-01")).map(
          (e) => e.startsOn,
        ),
      ).toEqual(["2027-12-24"]);
    });

    it("stores one schedule per tenant", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      expect(await repos.schedules.find(tenant)).toBeNull();
      const schedule = defaultSchedule("Europe/Madrid");
      await repos.schedules.save(tenant, schedule);
      expect(await repos.schedules.find(tenant)).toEqual(schedule);
      const changed = { ...schedule, timeZone: "Atlantic/Canary" };
      await repos.schedules.save(tenant, changed);
      expect(await repos.schedules.find(tenant)).toEqual(changed);
    });

    it("rejects overlapping confirmed bookings but allows them across tenants", async () => {
      const repos = await setup();
      const tenantA = await tenantIn(repos);
      const tenantB = await tenantIn(repos);
      const typeA = eventType(tenantA);
      const typeB = eventType(tenantB);
      await repos.eventTypes.save(typeA);
      await repos.eventTypes.save(typeB);

      const first = booking(
        tenantA,
        typeA.id,
        null,
        "2027-01-04T09:00:00Z",
        "2027-01-04T09:30:00Z",
      );
      await repos.bookings.create(first);
      await expect(
        repos.bookings.create(
          booking(
            tenantA,
            typeA.id,
            null,
            "2027-01-04T09:15:00Z",
            "2027-01-04T09:45:00Z",
          ),
        ),
      ).rejects.toBeInstanceOf(SlotUnavailableError);
      // Back to back is fine.
      await repos.bookings.create(
        booking(
          tenantA,
          typeA.id,
          null,
          "2027-01-04T09:30:00Z",
          "2027-01-04T10:00:00Z",
        ),
      );
      // Another tenant has its own calendar.
      await repos.bookings.create(
        booking(
          tenantB,
          typeB.id,
          null,
          "2027-01-04T09:00:00Z",
          "2027-01-04T09:30:00Z",
        ),
      );
      // A cancelled booking frees the slot.
      await repos.bookings.update({
        ...first,
        status: "cancelled",
        cancelledAt: new Date(),
      });
      await repos.bookings.create(
        booking(
          tenantA,
          typeA.id,
          null,
          "2027-01-04T09:00:00Z",
          "2027-01-04T09:30:00Z",
        ),
      );
      // A change read before the cancellation cannot bring it back.
      await expect(
        repos.bookings.update({
          ...first,
          startsAt: new Date("2027-01-04T10:00:00Z"),
          endsAt: new Date("2027-01-04T10:30:00Z"),
        }),
      ).rejects.toBeInstanceOf(BookingStateError);
      expect((await repos.bookings.findById(first.id))?.status).toBe(
        "cancelled",
      );
    });

    it("keeps one calendar per resource, only with the tenant's own resources", async () => {
      const repos = await setup();
      const tenantA = await tenantIn(repos);
      const tenantB = await tenantIn(repos);
      const typeA = eventType(tenantA);
      await repos.eventTypes.save(typeA);
      const lucia = resource(tenantA);
      await repos.resources.create(lucia);

      const nine = ["2027-01-04T09:00:00Z", "2027-01-04T09:30:00Z"] as const;
      const first = booking(tenantA, typeA.id, null, ...nine);
      await repos.bookings.create(first);
      // Same time, another chair: fine. Same chair: refused.
      const second = booking(tenantA, typeA.id, null, ...nine, {
        resourceId: lucia.id,
      });
      await repos.bookings.create(second);
      await expect(
        repos.bookings.create(booking(tenantA, typeA.id, null, ...nine)),
      ).rejects.toBeInstanceOf(SlotUnavailableError);

      // Moving a booking onto a busy chair is refused; onto a free one, saved.
      const ten = booking(
        tenantA,
        typeA.id,
        null,
        "2027-01-04T10:00:00Z",
        "2027-01-04T10:30:00Z",
      );
      await repos.bookings.create(ten);
      await expect(
        repos.bookings.update({
          ...ten,
          startsAt: first.startsAt,
          endsAt: first.endsAt,
        }),
      ).rejects.toBeInstanceOf(SlotUnavailableError);
      await repos.bookings.update({ ...ten, resourceId: lucia.id });
      expect((await repos.bookings.findById(ten.id))?.resourceId).toBe(
        lucia.id,
      );

      // Busy time says whose it is.
      const busy = await repos.bookings.listBusy(
        tenantA,
        at("2027-01-04T08:00:00Z"),
        at("2027-01-04T12:00:00Z"),
      );
      expect(busy.map((b) => [b.bookingId, b.resourceId]).sort()).toEqual(
        [
          [first.id, tenantA],
          [second.id, lucia.id],
          [ten.id, lucia.id],
        ].sort(),
      );

      // Another tenant's chair cannot take a booking, not even through update.
      await expect(
        repos.bookings.create(
          booking(tenantB, typeA.id, null, ...nine, { resourceId: lucia.id }),
        ),
      ).rejects.toThrow();
      await expect(
        repos.bookings.update({ ...first, resourceId: tenantB }),
      ).rejects.toThrow();
      expect((await repos.bookings.findById(first.id))?.resourceId).toBe(
        tenantA,
      );
    });

    it("keeps resources, their hours, days off and services per tenant", async () => {
      const repos = await setup();
      const tenantA = await tenantIn(repos);
      const tenantB = await tenantIn(repos);
      // The first resource again: nothing changes (two first bookings at once).
      await repos.resources.create({
        ...firstResource(tenantA, at("2026-12-05T10:00:00Z")),
        name: "Otro",
      });
      const lucia = resource(tenantA);
      await repos.resources.create(lucia);
      expect((await repos.resources.list(tenantA)).map((r) => r.name)).toEqual([
        "Puesto 1",
        "Lucía",
      ]);
      expect(await repos.resources.list(tenantB)).toHaveLength(1);

      // Updates only through the owner tenant.
      await repos.resources.update({ ...lucia, tenantId: tenantB, name: "X" });
      await repos.resources.update({
        ...lucia,
        name: "Lucía M.",
        active: false,
      });
      expect((await repos.resources.list(tenantA))[1]).toMatchObject({
        name: "Lucía M.",
        active: false,
      });

      // Own hours: saved, replaced, cleared; never for another tenant.
      const mornings = [[], [{ start: 540, end: 840 }], [], [], [], [], []];
      await repos.resources.saveSchedule(tenantA, lucia.id, mornings);
      await repos.resources.saveSchedule(tenantB, lucia.id, [
        [],
        [],
        [],
        [],
        [],
        [],
        [],
      ]);
      expect(await repos.resources.listSchedules(tenantA)).toEqual([
        { resourceId: lucia.id, days: mornings },
      ]);
      expect(await repos.resources.listSchedules(tenantB)).toEqual([]);
      await repos.resources.saveSchedule(tenantB, lucia.id, null);
      expect(await repos.resources.listSchedules(tenantA)).toHaveLength(1);
      await repos.resources.saveSchedule(tenantA, lucia.id, null);
      expect(await repos.resources.listSchedules(tenantA)).toEqual([]);

      // Days off.
      const holidays = {
        id: id(),
        tenantId: tenantA,
        resourceId: lucia.id,
        startsOn: "2027-08-01",
        endsOn: "2027-08-15",
        note: "Vacaciones",
        createdAt: at("2026-12-02T10:00:00Z"),
      };
      await repos.resources.addTimeOff(holidays);
      await expect(
        repos.resources.addTimeOff({
          ...holidays,
          id: id(),
          tenantId: tenantB,
        }),
      ).rejects.toThrow();
      expect(await repos.resources.listTimeOff(tenantA, "2027-08-15")).toEqual([
        holidays,
      ]);
      expect(await repos.resources.listTimeOff(tenantA, "2027-08-16")).toEqual(
        [],
      );
      expect(await repos.resources.listTimeOff(tenantB, "2027-01-01")).toEqual(
        [],
      );
      expect(await repos.resources.deleteTimeOff(tenantB, holidays.id)).toBe(
        false,
      );
      expect(await repos.resources.deleteTimeOff(tenantA, holidays.id)).toBe(
        true,
      );

      // Services: only the tenant's own, only on its own resources.
      const cut = eventType(tenantA);
      const beard = eventType(tenantA);
      const foreign = eventType(tenantB);
      for (const e of [cut, beard, foreign]) await repos.eventTypes.save(e);
      await repos.resources.setServices(tenantA, lucia.id, [
        cut.id,
        foreign.id,
      ]);
      await repos.resources.setServices(tenantB, lucia.id, [foreign.id]);
      expect(await repos.resources.listServiceLinks(tenantA)).toEqual([
        { eventTypeId: cut.id, resourceId: lucia.id },
      ]);
      expect(await repos.resources.listServiceLinks(tenantB)).toEqual([]);
      await repos.resources.setServices(tenantA, lucia.id, [beard.id]);
      expect(await repos.resources.listServiceLinks(tenantA)).toEqual([
        { eventTypeId: beard.id, resourceId: lucia.id },
      ]);
      await repos.resources.setServices(tenantA, lucia.id, []);
      expect(await repos.resources.listServiceLinks(tenantA)).toEqual([]);
    });

    it("lists a day by resource and keeps the client's choice, per tenant", async () => {
      const repos = await setup();
      const tenantA = await tenantIn(repos);
      const tenantB = await tenantIn(repos);
      const typeA = eventType(tenantA);
      const typeB = eventType(tenantB);
      await repos.eventTypes.save(typeA);
      await repos.eventTypes.save(typeB);
      const lucia = resource(tenantA);
      await repos.resources.create(lucia);

      const chosen = booking(
        tenantA,
        typeA.id,
        null,
        "2027-01-04T09:00:00Z",
        "2027-01-04T09:30:00Z",
        { resourceId: lucia.id, resourceRequested: true },
      );
      const any = booking(
        tenantA,
        typeA.id,
        null,
        "2027-01-04T08:00:00Z",
        "2027-01-04T08:30:00Z",
      );
      const cancelled = booking(
        tenantA,
        typeA.id,
        null,
        "2027-01-04T11:00:00Z",
        "2027-01-04T11:30:00Z",
        { status: "cancelled", cancelledAt: at("2027-01-01T10:00:00Z") },
      );
      const nextDay = booking(
        tenantA,
        typeA.id,
        null,
        "2027-01-05T09:00:00Z",
        "2027-01-05T09:30:00Z",
      );
      const otherTenant = booking(
        tenantB,
        typeB.id,
        null,
        "2027-01-04T09:00:00Z",
        "2027-01-04T09:30:00Z",
      );
      for (const b of [chosen, any, cancelled, nextDay, otherTenant])
        await repos.bookings.create(b);

      expect(
        (await repos.bookings.findById(chosen.id))?.resourceRequested,
      ).toBe(true);
      expect((await repos.bookings.findById(any.id))?.resourceRequested).toBe(
        false,
      );
      const day = await repos.bookings.listBetween(
        tenantA,
        at("2027-01-04T00:00:00Z"),
        at("2027-01-05T00:00:00Z"),
      );
      expect(day.map((b) => b.id)).toEqual([any.id, chosen.id]);
      expect(day[1].eventTitle).toBe(typeA.title);
      expect(
        (
          await repos.bookings.listBetween(
            tenantB,
            at("2027-01-04T00:00:00Z"),
            at("2027-01-05T00:00:00Z"),
          )
        ).map((b) => b.id),
      ).toEqual([otherTenant.id]);

      const now = at("2027-01-01T10:00:00Z");
      const ofLucia = await repos.bookings.list(tenantA, {
        scope: "upcoming",
        now,
        limit: 10,
        resourceId: lucia.id,
      });
      expect(ofLucia.map((b) => b.id)).toEqual([chosen.id]);
      expect(
        await repos.bookings.list(tenantB, {
          scope: "upcoming",
          now,
          limit: 10,
          resourceId: lucia.id,
        }),
      ).toEqual([]);
    });

    it("deletes only unused resources and counts their bookings per tenant", async () => {
      const repos = await setup();
      const tenantA = await tenantIn(repos);
      const tenantB = await tenantIn(repos);
      const typeA = eventType(tenantA);
      await repos.eventTypes.save(typeA);
      const lucia = resource(tenantA);
      const spare = resource(tenantA, { name: "Sillón 3" });
      await repos.resources.create(lucia);
      await repos.resources.create(spare);
      await repos.resources.saveSchedule(tenantA, spare.id, [
        [],
        [],
        [],
        [],
        [],
        [],
        [],
      ]);
      await repos.resources.setServices(tenantA, spare.id, [typeA.id]);
      await repos.bookings.create(
        booking(
          tenantA,
          typeA.id,
          null,
          "2027-01-04T09:00:00Z",
          "2027-01-04T09:30:00Z",
          {
            resourceId: lucia.id,
          },
        ),
      );
      await repos.bookings.create(
        booking(
          tenantA,
          typeA.id,
          null,
          "2026-11-04T09:00:00Z",
          "2026-11-04T09:30:00Z",
          {
            resourceId: lucia.id,
          },
        ),
      );
      const now = at("2026-12-20T10:00:00Z");
      expect(
        await repos.bookings.countPendingByResource(tenantA, lucia.id, now),
      ).toBe(1);
      expect(
        await repos.bookings.countPendingByResource(tenantB, lucia.id, now),
      ).toBe(0);
      expect(await repos.bookings.resourcesInUse(tenantA)).toEqual([lucia.id]);
      expect(await repos.bookings.resourcesInUse(tenantB)).toEqual([]);

      // Used: stays. Another tenant: no. Unused: gone, with its hours and links.
      expect(await repos.resources.delete(tenantA, lucia.id)).toBe(false);
      expect(await repos.resources.delete(tenantB, spare.id)).toBe(false);
      expect(await repos.resources.delete(tenantA, spare.id)).toBe(true);
      expect((await repos.resources.list(tenantA)).map((r) => r.id)).toEqual([
        tenantA,
        lucia.id,
      ]);
      expect(await repos.resources.listSchedules(tenantA)).toEqual([]);
      expect(await repos.resources.listServiceLinks(tenantA)).toEqual([]);
    });

    it("lists busy time, scopes and finds bookings by tenant", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      const other = await tenantIn(repos);
      const type = eventType(tenant);
      await repos.eventTypes.save(type);
      const past = booking(
        tenant,
        type.id,
        null,
        "2026-11-02T09:00:00Z",
        "2026-11-02T09:30:00Z",
      );
      const next = booking(
        tenant,
        type.id,
        null,
        "2027-01-05T09:00:00Z",
        "2027-01-05T09:30:00Z",
      );
      const later = booking(
        tenant,
        type.id,
        null,
        "2027-01-06T09:00:00Z",
        "2027-01-06T09:30:00Z",
      );
      const cancelled = booking(
        tenant,
        type.id,
        null,
        "2027-01-07T09:00:00Z",
        "2027-01-07T09:30:00Z",
        {
          status: "cancelled",
          cancelledAt: at("2026-12-02T10:00:00Z"),
          cancelReason: "Enfermo",
        },
      );
      for (const b of [past, later, next, cancelled])
        await repos.bookings.create(b);

      const busy = await repos.bookings.listBusy(
        tenant,
        at("2027-01-05T00:00:00Z"),
        at("2027-01-08T00:00:00Z"),
      );
      expect(busy.map((b) => b.start.toISOString()).sort()).toEqual([
        "2027-01-05T09:00:00.000Z",
        "2027-01-06T09:00:00.000Z",
      ]);
      expect(
        await repos.bookings.listBusy(
          other,
          at("2027-01-01T00:00:00Z"),
          at("2027-02-01T00:00:00Z"),
        ),
      ).toEqual([]);

      const now = at("2026-12-19T12:00:00Z");
      const upcoming = await repos.bookings.list(tenant, {
        scope: "upcoming",
        now,
        limit: 10,
      });
      expect(upcoming.map((b) => b.id)).toEqual([next.id, later.id]);
      expect(upcoming[0].eventTitle).toBe(type.title);
      expect(
        (
          await repos.bookings.list(tenant, { scope: "past", now, limit: 10 })
        ).map((b) => b.id),
      ).toEqual([past.id]);
      const cancelledList = await repos.bookings.list(tenant, {
        scope: "cancelled",
        now,
        limit: 10,
      });
      expect(cancelledList.map((b) => b.id)).toEqual([cancelled.id]);
      expect(cancelledList[0].cancelReason).toBe("Enfermo");

      // Pending = confirmed and not ended: next and later, not past or cancelled.
      expect(await repos.bookings.countPending(tenant, type.id, now)).toBe(2);
      expect(await repos.bookings.countPending(other, type.id, now)).toBe(0);

      expect(await repos.bookings.findById(next.id)).toEqual(next);
      expect(await repos.bookings.findInTenant(tenant, next.id)).toEqual(next);
      expect(await repos.bookings.findInTenant(other, next.id)).toBeNull();
    });

    it("lists bookings to remind once per start time, per tenant", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      const other = await tenantIn(repos);
      const type = eventType(tenant);
      await repos.eventTypes.save(type);
      const due = booking(
        tenant,
        type.id,
        null,
        "2027-01-05T09:00:00Z",
        "2027-01-05T09:30:00Z",
      );
      const phoneOnly = booking(
        tenant,
        type.id,
        null,
        "2027-01-05T10:00:00Z",
        "2027-01-05T10:30:00Z",
        { attendee: { name: "Luis", email: null, phone: "600" } },
      );
      const cancelled = booking(
        tenant,
        type.id,
        null,
        "2027-01-05T11:00:00Z",
        "2027-01-05T11:30:00Z",
        { status: "cancelled", cancelledAt: at("2026-12-02T10:00:00Z") },
      );
      const dayAfter = booking(
        tenant,
        type.id,
        null,
        "2027-01-06T09:00:00Z",
        "2027-01-06T09:30:00Z",
      );
      for (const b of [due, phoneOnly, cancelled, dayAfter])
        await repos.bookings.create(b);
      const from = at("2027-01-05T00:00:00Z");
      const to = at("2027-01-06T00:00:00Z");
      expect(
        (await repos.bookings.listToRemind(tenant, from, to)).map((b) => b.id),
      ).toEqual([due.id]);
      expect(await repos.bookings.listToRemind(other, from, to)).toEqual([]);

      // Another tenant cannot mark it.
      await repos.bookings.markReminded(other, due.id, due.startsAt);
      expect(await repos.bookings.listToRemind(tenant, from, to)).toHaveLength(
        1,
      );
      await repos.bookings.markReminded(tenant, due.id, due.startsAt);
      expect(await repos.bookings.listToRemind(tenant, from, to)).toEqual([]);

      // Moved within the day: due again, for its new time.
      const moved = {
        ...due,
        startsAt: at("2027-01-05T15:00:00Z"),
        endsAt: at("2027-01-05T15:30:00Z"),
      };
      await repos.bookings.update(moved);
      expect(
        (await repos.bookings.listToRemind(tenant, from, to)).map((b) =>
          b.startsAt.toISOString(),
        ),
      ).toEqual(["2027-01-05T15:00:00.000Z"]);
    });

    it("updates times, no-shows and internal notes, keeping the no-overlap rule", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      const other = await tenantIn(repos);
      const type = eventType(tenant);
      await repos.eventTypes.save(type);
      const contactId = id();
      await repos.contacts.create({
        id: contactId,
        tenantId: tenant,
        email: null,
        name: "Carmen",
        phone: "600 000 000",
        notes: null,
        tags: [],
        marketingConsent: NO_CONSENT,
        restrictedAt: null,
        createdAt: at("2026-11-01T10:00:00Z"),
      });
      // A phone-only client booked by the team: no email.
      const first = booking(
        tenant,
        type.id,
        contactId,
        "2026-11-02T09:00:00Z",
        "2026-11-02T09:30:00Z",
        {
          source: "panel",
          attendee: { name: "Carmen", email: null, phone: "600 000 000" },
        },
      );
      const second = booking(
        tenant,
        type.id,
        contactId,
        "2027-01-05T09:00:00Z",
        "2027-01-05T09:30:00Z",
      );
      const third = booking(
        tenant,
        type.id,
        null,
        "2027-01-05T10:00:00Z",
        "2027-01-05T10:30:00Z",
      );
      for (const b of [first, second, third]) await repos.bookings.create(b);
      expect(await repos.bookings.findById(first.id)).toEqual(first);

      // Moving onto another booking is refused; a free time is saved.
      await expect(
        repos.bookings.update({
          ...second,
          startsAt: at("2027-01-05T10:15:00Z"),
          endsAt: at("2027-01-05T10:45:00Z"),
        }),
      ).rejects.toBeInstanceOf(SlotUnavailableError);
      const moved = {
        ...second,
        startsAt: at("2027-01-05T11:00:00Z"),
        endsAt: at("2027-01-05T11:30:00Z"),
        internalNote: "Traer informe",
      };
      await repos.bookings.update(moved);
      expect(await repos.bookings.findById(second.id)).toEqual(moved);
      const busy = await repos.bookings.listBusy(
        tenant,
        at("2027-01-05T00:00:00Z"),
        at("2027-01-06T00:00:00Z"),
      );
      expect(
        busy.map((b) => `${b.bookingId}@${b.start.toISOString()}`).sort(),
      ).toEqual(
        [
          `${moved.id}@2027-01-05T11:00:00.000Z`,
          `${third.id}@2027-01-05T10:00:00.000Z`,
        ].sort(),
      );

      // No-show: listed with the past ones and counted apart.
      const missed = { ...first, status: "no_show" as const };
      await repos.bookings.update(missed);
      // Another tenant cannot touch it.
      await repos.bookings.update({
        ...missed,
        tenantId: other,
        internalNote: "x",
      });
      expect(await repos.bookings.findById(first.id)).toEqual(missed);
      const now = at("2026-12-19T12:00:00Z");
      expect(
        (
          await repos.bookings.list(tenant, { scope: "past", now, limit: 10 })
        ).map((b) => b.status),
      ).toEqual(["no_show"]);
      const [summary] = await repos.contacts.list(tenant, {
        search: "Carmen",
        now,
        limit: 10,
      });
      expect(summary.bookingsCount).toBe(1);
      expect(summary.noShowCount).toBe(1);
      expect(summary.lastBookingAt).toBeNull();
      expect(summary.nextBookingAt?.toISOString()).toBe(
        "2027-01-05T11:00:00.000Z",
      );
    });

    it("upserts contacts by email per tenant and summarises their bookings", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      const other = await tenantIn(repos);
      const created = at("2026-12-01T10:00:00Z");
      const first = await repos.contacts.upsertByEmail({
        id: id(),
        tenantId: tenant,
        email: "luis@example.com",
        name: "Luis",
        phone: "600000000",
        notes: null,
        tags: [],
        marketingConsent: NO_CONSENT,
        restrictedAt: null,
        createdAt: created,
      });
      const again = await repos.contacts.upsertByEmail({
        id: id(),
        tenantId: tenant,
        email: "luis@example.com",
        name: "Luis García",
        phone: null,
        notes: null,
        tags: [],
        marketingConsent: NO_CONSENT,
        restrictedAt: null,
        createdAt: created,
      });
      expect(again.id).toBe(first.id);
      // Anyone can book with this email: the card keeps its name.
      expect(again.name).toBe("Luis");
      expect(again.phone).toBe("600000000");

      const elsewhere = await repos.contacts.upsertByEmail({
        id: id(),
        tenantId: other,
        email: "luis@example.com",
        name: "Luis",
        phone: null,
        notes: null,
        tags: [],
        marketingConsent: NO_CONSENT,
        restrictedAt: null,
        createdAt: created,
      });
      expect(elsewhere.id).not.toBe(first.id);

      const type = eventType(tenant);
      await repos.eventTypes.save(type);
      await repos.bookings.create(
        booking(
          tenant,
          type.id,
          first.id,
          "2026-11-02T09:00:00Z",
          "2026-11-02T09:30:00Z",
        ),
      );
      await repos.bookings.create(
        booking(
          tenant,
          type.id,
          first.id,
          "2027-01-05T09:00:00Z",
          "2027-01-05T09:30:00Z",
        ),
      );

      const [summary] = await repos.contacts.list(tenant, {
        now: at("2026-12-19T12:00:00Z"),
        limit: 10,
      });
      expect(summary.id).toBe(first.id);
      expect(summary.bookingsCount).toBe(2);
      // Last = the latest visit that already happened; next = the first ahead.
      expect(summary.lastBookingAt?.toISOString()).toBe(
        "2026-11-02T09:00:00.000Z",
      );
      expect(summary.nextBookingAt?.toISOString()).toBe(
        "2027-01-05T09:00:00.000Z",
      );
      expect(
        await repos.contacts.list(tenant, {
          search: "lui",
          now: new Date(),
          limit: 10,
        }),
      ).toHaveLength(1);
      expect(
        await repos.contacts.list(tenant, {
          search: "nadie",
          now: new Date(),
          limit: 10,
        }),
      ).toHaveLength(0);
      expect(await repos.bookings.listByContact(tenant, first.id)).toHaveLength(
        2,
      );

      await repos.contacts.updateNotes(
        tenant,
        first.id,
        "Prefiere tardes",
        null,
      );
      expect((await repos.contacts.findById(tenant, first.id))?.notes).toBe(
        "Prefiere tardes",
      );
      expect(await repos.contacts.findById(other, first.id)).toBeNull();
    });

    it("creates and edits contacts by hand, with tags, without email clashes", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      const other = await tenantIn(repos);
      const now = at("2026-12-19T12:00:00Z");
      const base = {
        notes: null,
        marketingConsent: NO_CONSENT,
        restrictedAt: null,
        createdAt: now,
      };

      const phoneOnly = id();
      await repos.contacts.create({
        id: phoneOnly,
        tenantId: tenant,
        email: null,
        name: "Carmen Ruiz",
        phone: "+34 611 22 33 44",
        tags: ["Bono 10", "VIP"],
        ...base,
      });
      // Several contacts without email can coexist.
      await repos.contacts.create({
        id: id(),
        tenantId: tenant,
        email: null,
        name: "Paco 100%_real",
        phone: "622000000",
        tags: ["vip"],
        ...base,
      });
      const ana = id();
      await repos.contacts.create({
        id: ana,
        tenantId: tenant,
        email: "ana@example.com",
        name: "Ana",
        phone: null,
        tags: [],
        ...base,
      });

      await expect(
        repos.contacts.create({
          id: id(),
          tenantId: tenant,
          email: "ana@example.com",
          name: "Otra Ana",
          phone: null,
          tags: [],
          ...base,
        }),
      ).rejects.toThrow(ContactEmailTakenError);
      // The same email is fine in another business.
      await repos.contacts.create({
        id: id(),
        tenantId: other,
        email: "ana@example.com",
        name: "Ana",
        phone: null,
        tags: ["VIP"],
        ...base,
      });

      expect(
        (await repos.contacts.findByEmail(tenant, "ana@example.com"))?.id,
      ).toBe(ana);
      expect(await repos.contacts.findByEmail(other, "nadie@example.com")).toBe(
        null,
      );

      await repos.contacts.update(
        tenant,
        phoneOnly,
        {
          name: "Carmen Ruiz López",
          email: "carmen@example.com",
          phone: "611223344",
          tags: ["Bono 10"],
        },
        null,
      );
      const carmen = await repos.contacts.findById(tenant, phoneOnly);
      expect(carmen).toMatchObject({
        name: "Carmen Ruiz López",
        email: "carmen@example.com",
        phone: "611223344",
        tags: ["Bono 10"],
      });
      await expect(
        repos.contacts.update(
          tenant,
          phoneOnly,
          {
            name: "Carmen",
            email: "ana@example.com",
            phone: null,
            tags: [],
          },
          null,
        ),
      ).rejects.toThrow(ContactEmailTakenError);

      const names = async (options: { search?: string; tag?: string }) =>
        (await repos.contacts.list(tenant, { ...options, now, limit: 10 }))
          .map((c) => c.name)
          .sort();
      expect(await names({ search: "6112" })).toEqual(["Carmen Ruiz López"]);
      expect(await names({ search: "100%_" })).toEqual(["Paco 100%_real"]);
      expect(await names({ search: "%" })).toEqual(["Paco 100%_real"]);
      expect(await names({ tag: "VIP" })).toEqual(["Paco 100%_real"]);
      expect(await names({ tag: "bono 10" })).toEqual(["Carmen Ruiz López"]);

      expect(await repos.contacts.listTags(tenant)).toEqual([
        { tag: "Bono 10", count: 1 },
        { tag: "vip", count: 1 },
      ]);
      expect(await repos.contacts.listTags(other)).toEqual([
        { tag: "VIP", count: 1 },
      ]);
    });

    it("records consent, merges cards and erases a client, per tenant", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      const other = await tenantIn(repos);
      const type = eventType(tenant);
      await repos.eventTypes.save(type);
      const contact = (overrides: Partial<Contact>): Contact => ({
        id: id(),
        tenantId: tenant,
        email: null,
        name: "Carmen",
        phone: null,
        notes: null,
        tags: [],
        marketingConsent: NO_CONSENT,
        restrictedAt: null,
        createdAt: at("2026-11-01T10:00:00Z"),
        ...overrides,
      });
      const log = (tenantId: string, contactId: string, minute: number) =>
        repos.activity.record({
          id: id(),
          tenantId,
          contactId,
          actor: minute % 2 ? { userId: "", name: "Javi" } : null,
          action: "contact_updated",
          detail: `cambio ${minute}`,
          createdAt: at(`2026-12-01T10:0${minute}:00Z`),
        });

      // Consent
      const withMail = contact({ email: "carmen@example.com" });
      await repos.contacts.create(withMail);
      const consent = {
        given: true,
        at: at("2026-12-02T10:00:00Z"),
        source: "panel" as const,
      };
      await repos.contacts.setConsent(other, withMail.id, consent);
      expect(
        (await repos.contacts.findById(tenant, withMail.id))?.marketingConsent,
      ).toEqual(NO_CONSENT);
      await repos.contacts.setConsent(tenant, withMail.id, consent);
      expect(
        (await repos.contacts.findById(tenant, withMail.id))?.marketingConsent,
      ).toEqual(consent);

      // Activity: newest first, per tenant
      await log(tenant, withMail.id, 1);
      await log(tenant, withMail.id, 2);
      const entries = await repos.activity.listByContact(
        tenant,
        withMail.id,
        10,
      );
      expect(entries.map((e) => e.detail)).toEqual(["cambio 2", "cambio 1"]);
      expect(entries[1].actor?.name).toBe("Javi");
      expect(entries[0].actor).toBeNull();
      expect(
        await repos.activity.listByContact(other, withMail.id, 10),
      ).toEqual([]);

      // Merge a phone-only card into the one with email
      const phoneOnly = contact({ phone: "600 111 222" });
      await repos.contacts.create(phoneOnly);
      const past = booking(
        tenant,
        type.id,
        phoneOnly.id,
        "2026-11-10T09:00:00Z",
        "2026-11-10T09:30:00Z",
      );
      await repos.bookings.create(past);
      await log(tenant, phoneOnly.id, 3);
      // Another tenant cannot merge them.
      await repos.contacts.merge(
        other,
        { ...withMail },
        phoneOnly.id,
        sealed(other),
      );
      expect(
        await repos.contacts.findById(tenant, phoneOnly.id),
      ).not.toBeNull();

      const merged = {
        ...withMail,
        phone: "600 111 222",
        marketingConsent: consent,
      };
      await repos.contacts.merge(tenant, merged, phoneOnly.id, sealed(tenant));
      expect(await repos.contacts.findById(tenant, phoneOnly.id)).toBeNull();
      expect(await repos.contacts.findById(tenant, withMail.id)).toEqual(
        merged,
      );
      expect((await repos.bookings.findById(past.id))?.contactId).toBe(
        withMail.id,
      );
      expect(
        (await repos.activity.listByContact(tenant, withMail.id, 10)).length,
      ).toBe(3);

      // Erase: another tenant cannot; then the bookings stay, anonymous
      await repos.contacts.erase(other, withMail.id, sealed(other));
      expect(await repos.contacts.findById(tenant, withMail.id)).not.toBeNull();
      await repos.bookings.update({
        ...past,
        contactId: withMail.id,
        status: "cancelled",
        cancelledAt: at("2026-11-09T10:00:00Z"),
        cancelReason: "Me llamo Carmen y no puedo",
        internalNote: "Dolor de espalda",
      });
      await repos.contacts.erase(
        tenant,
        withMail.id,
        sealed(tenant, "2000-01-01"),
      );
      expect(await repos.contacts.findById(tenant, withMail.id)).toBeNull();
      expect(
        await repos.activity.listByContact(tenant, withMail.id, 10),
      ).toEqual([]);
      const anonymous = await repos.bookings.findById(past.id);
      expect(anonymous).toMatchObject({
        contactId: null,
        attendee: { name: ERASED_NAME, email: null, phone: null },
        notes: null,
        internalNote: null,
        cancelReason: null,
        status: "cancelled",
        attendeeTimeZone: "UTC",
        createdAt: at("2026-11-10T00:00:00Z"),
        cancelledAt: at("2026-11-10T00:00:00Z"),
      });
      expect(anonymous?.manageToken).not.toBe(past.manageToken);

      // Sealed copies: only for what really happened, destroyed on their date.
      expect(await repos.blocked.count(other)).toBe(0);
      expect(await repos.blocked.count(tenant)).toBe(2);
      expect(
        await repos.blocked.destroyExpired(at("2026-12-02T10:00:00Z")),
      ).toBe(1);
      expect(await repos.blocked.count(tenant)).toBe(1);
      // The booking left by the erased client goes with the sealed copy.
      expect(await repos.bookings.findById(past.id)).toBeNull();
    });

    it("keeps proof of consent, corrects bookings and finds inactive clients", async () => {
      const repos = await setup();
      const tenant = await tenantIn(repos);
      const other = await tenantIn(repos);
      const type = eventType(tenant);
      await repos.eventTypes.save(type);
      const card = (name: string, email: string): Contact => ({
        id: id(),
        tenantId: tenant,
        email,
        name,
        phone: null,
        notes: null,
        tags: [],
        marketingConsent: NO_CONSENT,
        restrictedAt: null,
        createdAt: at("2023-01-01T10:00:00Z"),
      });
      const ana = card("Ana", "ana@example.com");
      const luis = card("Luis", "luis@example.com");
      await repos.contacts.create(ana);
      await repos.contacts.create(luis);

      const token = id();
      const event = {
        id: id(),
        tenantId: tenant,
        contactId: ana.id,
        kind: "requested" as const,
        source: "online" as const,
        text: "Quiero",
        email: ana.email,
        token,
        actorName: null,
        createdAt: at("2026-12-01T10:00:00Z"),
      };
      await repos.consents.record(event);
      await repos.consents.record({
        ...event,
        id: id(),
        kind: "confirmed",
        token: null,
        createdAt: at("2026-12-01T10:05:00Z"),
      });
      expect(await repos.consents.findByToken(token)).toEqual(event);
      expect(await repos.consents.findByToken(id())).toBeNull();
      expect(
        (await repos.consents.listByContact(tenant, ana.id)).map((e) => e.kind),
      ).toEqual(["confirmed", "requested"]);
      expect(await repos.consents.listByContact(other, ana.id)).toEqual([]);

      // Booking online with a known email never renames the card.
      const known = await repos.contacts.upsertByEmail({
        ...card("Otra persona", "ana@example.com"),
        phone: "600 111 222",
      });
      expect(known).toMatchObject({ name: "Ana", phone: "600 111 222" });

      // Own booking and one made for her daughter with the same email.
      const own = booking(
        tenant,
        type.id,
        ana.id,
        "2026-11-10T09:00:00Z",
        "2026-11-10T09:30:00Z",
      );
      const child = booking(
        tenant,
        type.id,
        ana.id,
        "2026-11-11T09:00:00Z",
        "2026-11-11T09:30:00Z",
        { attendee: { name: "Sara", email: "ana@example.com", phone: null } },
      );
      await repos.bookings.create(own);
      await repos.bookings.create(child);
      const details = {
        name: "Ana Pérez",
        email: "ana.perez@example.com",
        phone: "600 111 222",
        tags: [],
      };
      await repos.contacts.update(other, ana.id, details, sealed(other));
      expect((await repos.contacts.findById(tenant, ana.id))?.name).toBe("Ana");
      expect(await repos.blocked.count(other)).toBe(0);
      await repos.contacts.update(tenant, ana.id, details, sealed(tenant));
      expect(await repos.blocked.count(tenant)).toBe(1);
      expect((await repos.bookings.findById(own.id))?.attendee).toEqual({
        name: "Ana Pérez",
        email: "ana.perez@example.com",
        phone: null,
      });
      expect((await repos.bookings.findById(child.id))?.attendee).toEqual({
        name: "Sara",
        email: "ana.perez@example.com",
        phone: null,
      });

      // Luis never booked; Ana did in November.
      const cutoff = at("2024-01-01T00:00:00Z");
      expect(
        (await repos.contacts.listInactive(tenant, cutoff, 10)).map(
          (c) => c.id,
        ),
      ).toEqual([luis.id]);
      expect(await repos.contacts.listInactive(other, cutoff, 10)).toEqual([]);
      const limited = at("2026-12-05T10:00:00Z");
      await repos.contacts.setRestricted(other, luis.id, limited);
      expect(
        (await repos.contacts.findById(tenant, luis.id))?.restrictedAt,
      ).toBe(null);
      await repos.contacts.setRestricted(tenant, luis.id, limited);
      expect(await repos.contacts.listInactive(tenant, cutoff, 10)).toEqual([]);
      expect(
        await repos.contacts.listInactive(
          tenant,
          at("2022-01-01T00:00:00Z"),
          9,
        ),
      ).toEqual([]);
    });
  });
}
