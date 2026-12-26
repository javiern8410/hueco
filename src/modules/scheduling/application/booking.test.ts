import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BookingNotFoundError,
  BookingStateError,
  SlotUnavailableError,
} from "../domain/booking";
import { ContactRestrictedError } from "../domain/contact";
import { firstResource } from "../domain/resource";
import { createInMemoryRepositories } from "../infrastructure/in-memory-repositories";
import { makeAvailability } from "./availability";
import {
  EventTypeUnavailableError,
  InvalidStaffBookingError,
  makeBooking,
} from "./booking";
import { makeEventTypes } from "./event-types";
import type { BookingNotifier, TenantContext } from "./ports";

const tenant: TenantContext = {
  id: "t1",
  name: "Clínica Sol",
  slug: "clinica-sol",
  timeZone: "Europe/Madrid",
  notifyEmail: "hola@clinica.test",
  panelMaxDaysAhead: 90,
};
const now = new Date("2027-01-01T12:00:00Z");

function setup() {
  const repos = createInMemoryRepositories();
  let n = 0;
  const ids = { next: () => `id-${++n}` };
  const clock = { now: () => now };
  const notifier: BookingNotifier = {
    bookingCreated: vi.fn(async () => {}),
    bookingCancelled: vi.fn(async () => {}),
    bookingRescheduled: vi.fn(async () => {}),
    bookingResourceChanged: vi.fn(async () => {}),
    bookingReminder: vi.fn(async () => {}),
    consentRequested: vi.fn(async () => {}),
  };
  const onNotifyError = vi.fn();
  const booking = makeBooking({
    ...repos,
    sealer: { seal: (plain) => plain },
    notifier,
    clock,
    ids,
    tokens: { next: () => `tok-${++n}` },
    onNotifyError,
  });
  const eventTypes = makeEventTypes({
    eventTypes: repos.eventTypes,
    clock,
    ids,
  });
  // The business's first resource, as the app creates it.
  void repos.resources.create(firstResource(tenant.id, now));
  return { repos, booking, eventTypes, notifier, onNotifyError };
}

const request = (start: string, email = "ana@example.com") => ({
  name: "Ana",
  email,
  phone: "",
  notes: "",
  start,
  timeZone: "Europe/Madrid",
});

describe("booking flow", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(async () => {
    ctx = setup();
    await ctx.eventTypes.create(tenant.id, {
      title: "Primera visita",
      slug: "visita",
      description: "",
      price: "30 €",
      durationMinutes: 60,
      locationType: "in_person",
      locationValue: "",
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 0,
      minNoticeMinutes: 0,
      maxDaysAhead: 60,
      slotIntervalMinutes: "",
      active: true,
    });
  });

  it("lists slots, books one, and removes it from the list", async () => {
    const type = await ctx.booking.activeEventType(tenant, "visita");
    const from = new Date("2027-01-04T00:00:00+01:00");
    const to = new Date("2027-01-05T00:00:00+01:00");
    const before = await ctx.booking.slots(tenant, type, from, to);
    expect(before).toHaveLength(8);

    const booked = await ctx.booking.book(
      tenant,
      "visita",
      request("2027-01-04T08:00:00.000Z"),
    );
    expect(booked.status).toBe("confirmed");
    expect(booked.endsAt.toISOString()).toBe("2027-01-04T09:00:00.000Z");
    expect(booked.contactId).toBeTruthy();
    expect(ctx.notifier.bookingCreated).toHaveBeenCalledOnce();

    const after = await ctx.booking.slots(tenant, type, from, to);
    expect(after).toHaveLength(7);
  });

  it("offers and takes nothing on a closed day, but keeps its bookings", async () => {
    const type = await ctx.booking.activeEventType(tenant, "visita");
    await ctx.booking.book(
      tenant,
      "visita",
      request("2027-01-04T08:00:00.000Z"),
    );
    const availability = makeAvailability({
      schedules: ctx.repos.schedules,
      bookings: ctx.repos.bookings,
      clock: { now: () => now },
      ids: { next: () => "closed-1" },
    });
    const added = await availability.addException(tenant, {
      startsOn: "2027-01-04",
      ranges: [],
      note: "Inventario",
    });
    expect(added.bookings).toBe(1);
    // Other hours that still hold the booking (9:00-10:00 Madrid): no warning.
    await availability.removeException(tenant.id, "closed-1");
    const shorter = await availability.addException(tenant, {
      startsOn: "2027-01-04",
      ranges: [{ start: "09:00", end: "12:00" }],
    });
    expect(shorter.bookings).toBe(0);
    await availability.removeException(tenant.id, "closed-1");
    await availability.addException(tenant, {
      startsOn: "2027-01-04",
      ranges: [],
      note: "Inventario",
    });
    const from = new Date("2027-01-04T00:00:00+01:00");
    const to = new Date("2027-01-05T00:00:00+01:00");
    expect(await ctx.booking.slots(tenant, type, from, to)).toEqual([]);
    await expect(
      ctx.booking.book(
        tenant,
        "visita",
        request("2027-01-04T10:00:00.000Z", "luis@example.com"),
      ),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
    expect(await availability.exceptions(tenant)).toMatchObject([
      { note: "Inventario", bookings: 1 },
    ]);
    await availability.removeException(tenant.id, "closed-1");
    expect(await ctx.booking.slots(tenant, type, from, to)).toHaveLength(7);
  });

  it("asks to confirm marketing emails only when ticked, and logs the booking", async () => {
    const first = await ctx.booking.book(tenant, "visita", {
      ...request("2027-01-04T08:00:00.000Z"),
      marketingConsent: true,
    });
    const contactId = first.contactId ?? "";
    const saved = await ctx.repos.contacts.findById(tenant.id, contactId);
    // Ticking it is not enough: anyone can type any email.
    expect(saved?.marketingConsent.given).toBe(false);
    // Booking again the same day does not send another request.
    await ctx.booking.book(tenant, "visita", {
      ...request("2027-01-04T10:00:00.000Z"),
      name: "Otra persona",
      marketingConsent: true,
    });
    expect(ctx.notifier.consentRequested).toHaveBeenCalledTimes(1);
    const again = await ctx.repos.contacts.findById(tenant.id, contactId);
    expect(again?.name).toBe("Ana");

    const log = await ctx.repos.activity.listByContact(
      tenant.id,
      contactId,
      10,
    );
    expect(log.map((e) => [e.action, e.actor])).toEqual(
      expect.arrayContaining([
        ["booked_online", null],
        ["consent_requested", null],
      ]),
    );
    expect(log.find((e) => e.action === "booked_online")?.detail).toBe(
      "Primera visita · lun 4 ene, 09:00",
    );

    // The team cancels: the log names who.
    await ctx.booking.cancelByTenant(
      { ...tenant, actor: { userId: "u1", name: "Javi" } },
      first.id,
      null,
    );
    const cancelled = (
      await ctx.repos.activity.listByContact(tenant.id, contactId, 10)
    ).find((e) => e.action === "booking_cancelled");
    expect(cancelled?.actor?.name).toBe("Javi");
  });

  it("does not book online for a card whose use is limited", async () => {
    await ctx.repos.contacts.upsertByEmail({
      id: "c-limited",
      tenantId: tenant.id,
      email: "limitada@example.com",
      name: "Limitada",
      phone: null,
      notes: null,
      tags: [],
      marketingConsent: { given: false, at: null, source: null },
      restrictedAt: now,
      createdAt: now,
    } as never);
    await expect(
      ctx.booking.book(
        tenant,
        "visita",
        request("2027-01-04T08:00:00.000Z", "limitada@example.com"),
      ),
    ).rejects.toBeInstanceOf(ContactRestrictedError);
    expect(ctx.notifier.bookingCreated).not.toHaveBeenCalled();
    const card = await ctx.repos.contacts.findByEmail(
      tenant.id,
      "limitada@example.com",
    );
    expect(card?.phone).toBeNull();
  });

  it("refuses a taken slot, a slot outside hours and inactive services", async () => {
    await ctx.booking.book(
      tenant,
      "visita",
      request("2027-01-04T08:00:00.000Z"),
    );
    await expect(
      ctx.booking.book(
        tenant,
        "visita",
        request("2027-01-04T08:00:00.000Z", "luis@example.com"),
      ),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
    await expect(
      ctx.booking.book(tenant, "visita", request("2027-01-04T13:00:00.000Z")),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
    await expect(
      ctx.booking.book(tenant, "nope", request("2027-01-04T10:00:00.000Z")),
    ).rejects.toBeInstanceOf(EventTypeUnavailableError);
  });

  it("does not leak across tenants", async () => {
    const other = { ...tenant, id: "t2", slug: "otra" };
    await expect(
      ctx.booking.book(other, "visita", request("2027-01-04T08:00:00.000Z")),
    ).rejects.toBeInstanceOf(EventTypeUnavailableError);
  });

  it("keeps the booking when the email fails", async () => {
    vi.mocked(ctx.notifier.bookingCreated).mockRejectedValueOnce(
      new Error("smtp down"),
    );
    const booked = await ctx.booking.book(
      tenant,
      "visita",
      request("2027-01-04T08:00:00.000Z"),
    );
    expect(await ctx.repos.bookings.findById(booked.id)).not.toBeNull();
    expect(ctx.onNotifyError).toHaveBeenCalledOnce();
  });

  it("lets the attendee cancel with the token and frees the slot", async () => {
    const booked = await ctx.booking.book(
      tenant,
      "visita",
      request("2027-01-04T08:00:00.000Z"),
    );
    await expect(
      ctx.booking.cancelByAttendee(tenant, booked.id, "wrong", null),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
    await expect(
      ctx.booking.findByToken(booked.id, "wrong"),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
    expect(
      (await ctx.booking.findByToken(booked.id, booked.manageToken)).id,
    ).toBe(booked.id);

    const cancelled = await ctx.booking.cancelByAttendee(
      tenant,
      booked.id,
      booked.manageToken,
      "Viaje",
    );
    expect(cancelled.status).toBe("cancelled");
    expect(ctx.notifier.bookingCancelled).toHaveBeenCalledOnce();
    await ctx.booking.book(
      tenant,
      "visita",
      request("2027-01-04T08:00:00.000Z", "luis@example.com"),
    );
  });

  it("lets the business cancel only its own bookings", async () => {
    const booked = await ctx.booking.book(
      tenant,
      "visita",
      request("2027-01-04T08:00:00.000Z"),
    );
    await expect(
      ctx.booking.cancelByTenant({ ...tenant, id: "t2" }, booked.id, null),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
    expect(
      (await ctx.booking.cancelByTenant(tenant, booked.id, null)).status,
    ).toBe("cancelled");
  });
});

describe("bookings made and managed by the team", () => {
  let ctx: ReturnType<typeof setup>;
  let typeId: string;
  beforeEach(async () => {
    ctx = setup();
    // A day of notice and a 7-day horizon online: the team uses its own rules.
    const type = await ctx.eventTypes.create(tenant.id, {
      title: "Sesión",
      slug: "sesion",
      description: "",
      price: "30 €",
      durationMinutes: 60,
      locationType: "in_person",
      locationValue: "",
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 0,
      minNoticeMinutes: 1440,
      maxDaysAhead: 7,
      slotIntervalMinutes: "",
      active: true,
    });
    typeId = type.id;
  });

  const staff = (start: string, overrides = {}) => ({
    eventTypeId: typeId,
    start,
    contact: { name: "Carmen Ruiz", email: "", phone: "600 111 222" },
    internalNote: "  Llamó por teléfono ",
    notifyAttendee: true,
    ...overrides,
  });

  it("offers the day's free times without the online limits", async () => {
    const type = await ctx.repos.eventTypes.findById(tenant.id, typeId);
    if (!type) throw new Error("missing type");
    // Today (Friday 1 January 2027, 13:00 in Madrid): only what is left (the default hours close 14:00-16:00).
    const today = await ctx.booking.staffSlots(tenant, type, "2027-01-01");
    expect(today.map((d) => d.toISOString())).toEqual([
      "2027-01-01T12:00:00.000Z",
      "2027-01-01T15:00:00.000Z",
      "2027-01-01T16:00:00.000Z",
      "2027-01-01T17:00:00.000Z",
    ]);
    // Two months ahead, beyond the 7 days clients get.
    expect(
      await ctx.booking.staffSlots(tenant, type, "2027-03-01"),
    ).toHaveLength(8);
    // Beyond the business's 90 days: nothing, unless it allows more.
    expect(await ctx.booking.staffSlots(tenant, type, "2027-04-05")).toEqual(
      [],
    );
    expect(
      await ctx.booking.staffSlots(
        { ...tenant, panelMaxDaysAhead: 120 },
        type,
        "2027-04-05",
      ),
    ).toHaveLength(8);
    // Weekend: closed.
    expect(await ctx.booking.staffSlots(tenant, type, "2027-01-02")).toEqual(
      [],
    );
  });

  it("books a phone-only client, creating their card, without emailing the business", async () => {
    const booked = await ctx.booking.bookByStaff(
      tenant,
      staff("2027-01-01T12:00:00.000Z"),
    );
    expect(booked).toMatchObject({
      status: "confirmed",
      source: "panel",
      attendee: { name: "Carmen Ruiz", email: null, phone: "600 111 222" },
      internalNote: "Llamó por teléfono",
      attendeeTimeZone: "Europe/Madrid",
    });
    const card = await ctx.repos.contacts.findById(
      tenant.id,
      booked.contactId ?? "",
    );
    expect(card?.name).toBe("Carmen Ruiz");
    expect(ctx.notifier.bookingCreated).toHaveBeenCalledWith(
      expect.objectContaining({ booking: booked }),
      { attendee: true, business: true },
    );

    // Same time again: taken. Outside hours: refused.
    await expect(
      ctx.booking.bookByStaff(tenant, staff("2027-01-01T12:00:00.000Z")),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
    await expect(
      ctx.booking.bookByStaff(tenant, staff("2027-01-01T19:00:00.000Z")),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
  });

  it("books an existing client and reuses a card found by email", async () => {
    const online = await ctx.booking.bookByStaff(
      tenant,
      staff("2027-01-04T08:00:00.000Z", {
        contact: { name: "Luis", email: "Luis@Example.com", phone: "" },
        notifyAttendee: false,
      }),
    );
    const again = await ctx.booking.bookByStaff(
      tenant,
      staff("2027-01-04T09:00:00.000Z", {
        contact: { name: "Luis G.", email: "luis@example.com", phone: "" },
      }),
    );
    expect(again.contactId).toBe(online.contactId);
    const byId = await ctx.booking.bookByStaff(
      tenant,
      staff("2027-01-04T10:00:00.000Z", {
        contactId: online.contactId,
        contact: undefined,
      }),
    );
    expect(byId.attendee.email).toBe("luis@example.com");
    expect(ctx.notifier.bookingCreated).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      { attendee: false, business: true },
    );
  });

  it("counts a service's pending bookings, which survive hiding it", async () => {
    await ctx.booking.bookByStaff(tenant, staff("2027-01-04T08:00:00.000Z"));
    await ctx.booking.bookByStaff(tenant, staff("2027-01-04T09:00:00.000Z"));
    expect(await ctx.booking.pendingForEventType(tenant.id, typeId)).toBe(2);
    const type = await ctx.eventTypes.get(tenant.id, typeId);
    await ctx.repos.eventTypes.save({ ...type, active: false });
    expect(await ctx.booking.pendingForEventType(tenant.id, typeId)).toBe(2);
    expect(await ctx.booking.pendingForEventType("t2", typeId)).toBe(0);
  });

  it("does not book hidden services", async () => {
    const hidden = await ctx.eventTypes.create(tenant.id, {
      title: "Interna",
      slug: "interna",
      description: "",
      price: "30 €",
      durationMinutes: 60,
      locationType: "in_person",
      locationValue: "",
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 0,
      minNoticeMinutes: 0,
      maxDaysAhead: 30,
      slotIntervalMinutes: "",
      active: false,
    });
    const error = await ctx.booking
      .bookByStaff(
        tenant,
        staff("2027-01-04T08:00:00.000Z", { eventTypeId: hidden.id }),
      )
      .catch((e) => e);
    expect(error).toBeInstanceOf(InvalidStaffBookingError);
    expect(error.fields).toEqual({ eventTypeId: "Elige un servicio" });
  });

  it("explains what is missing", async () => {
    const error = await ctx.booking
      .bookByStaff(tenant, {
        eventTypeId: "nope",
        start: "",
        contact: { name: "", email: "", phone: "" },
        notifyAttendee: false,
      })
      .catch((e) => e);
    expect(error).toBeInstanceOf(InvalidStaffBookingError);
    expect(Object.keys(error.fields).sort()).toEqual([
      "email",
      "eventTypeId",
      "name",
      "start",
    ]);
    await expect(
      ctx.booking.bookByStaff(tenant, {
        ...staff("2027-01-04T08:00:00.000Z"),
        contactId: "someone-else",
      }),
    ).rejects.toBeInstanceOf(InvalidStaffBookingError);
  });

  it("reschedules to a free time, even overlapping its own old time", async () => {
    const booked = await ctx.booking.bookByStaff(
      tenant,
      staff("2027-01-04T08:00:00.000Z"),
    );
    await ctx.booking.bookByStaff(tenant, staff("2027-01-04T10:00:00.000Z"));
    await expect(
      ctx.booking.reschedule(
        tenant,
        booked.id,
        "2027-01-04T10:00:00.000Z",
        true,
      ),
    ).rejects.toBeInstanceOf(SlotUnavailableError);

    const type = await ctx.repos.eventTypes.findById(tenant.id, typeId);
    if (!type) throw new Error("missing type");
    const free = await ctx.booking.staffSlots(
      tenant,
      type,
      "2027-01-04",
      booked.id,
    );
    expect(free.map((d) => d.toISOString())).toContain(
      "2027-01-04T08:00:00.000Z",
    );

    const moved = await ctx.booking.reschedule(
      tenant,
      booked.id,
      "2027-01-04T09:00:00.000Z",
      true,
    );
    expect(moved.startsAt.toISOString()).toBe("2027-01-04T09:00:00.000Z");
    expect(moved.endsAt.toISOString()).toBe("2027-01-04T10:00:00.000Z");
    expect(ctx.notifier.bookingRescheduled).toHaveBeenCalledWith(
      expect.objectContaining({
        previousStartsAt: new Date("2027-01-04T08:00:00.000Z"),
      }),
      { attendee: true, business: true },
    );
    // Without telling the client, the business still gets its copy.
    await ctx.booking.reschedule(
      tenant,
      booked.id,
      "2027-01-04T12:00:00.000Z",
      false,
    );
    expect(ctx.notifier.bookingRescheduled).toHaveBeenLastCalledWith(
      expect.anything(),
      { attendee: false, business: true },
    );
    await expect(
      ctx.booking.reschedule(
        { ...tenant, id: "t2" },
        booked.id,
        "2027-01-04T13:00:00.000Z",
        false,
      ),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
  });

  it("marks a past booking as a no-show, undoes it and keeps a note", async () => {
    const booked = await ctx.booking.bookByStaff(
      tenant,
      staff("2027-01-04T08:00:00.000Z"),
    );
    // Not yet: it has not started.
    await expect(
      ctx.booking.markNoShow(tenant, booked.id),
    ).rejects.toBeInstanceOf(BookingStateError);

    const later = setup();
    const repos = later.repos;
    await repos.bookings.create({
      ...booked,
      startsAt: new Date("2026-12-28T09:00:00Z"),
      endsAt: new Date("2026-12-28T10:00:00Z"),
    });
    const missed = await later.booking.markNoShow(tenant, booked.id);
    expect(missed.status).toBe("no_show");
    await expect(
      later.booking.markNoShow(tenant, booked.id),
    ).rejects.toBeInstanceOf(BookingStateError);
    expect((await later.booking.markAttended(tenant, booked.id)).status).toBe(
      "confirmed",
    );
    await expect(
      later.booking.markAttended(tenant, booked.id),
    ).rejects.toBeInstanceOf(BookingStateError);

    const noted = await later.booking.setInternalNote(
      tenant,
      booked.id,
      "  Trabajamos lumbares. ",
    );
    expect(noted.internalNote).toBe("Trabajamos lumbares.");
    expect(
      (await later.booking.setInternalNote(tenant, booked.id, "   "))
        .internalNote,
    ).toBeNull();
    await expect(
      later.booking.setInternalNote({ ...tenant, id: "t2" }, booked.id, "x"),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
  });
});

describe("the client moves their booking and is reminded of it", () => {
  let ctx: ReturnType<typeof setup>;
  const service = (overrides: Record<string, unknown> = {}) => ({
    title: "Corte",
    slug: "corte",
    description: "",
    price: "20 €",
    durationMinutes: 60,
    locationType: "in_person" as const,
    locationValue: "",
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 0,
    minNoticeMinutes: 120,
    maxDaysAhead: 60,
    slotIntervalMinutes: "",
    active: true,
    ...overrides,
  });
  beforeEach(async () => {
    ctx = setup();
    await ctx.eventTypes.create(tenant.id, service());
  });

  it("moves it to a free time with its token, until the notice", async () => {
    const booked = await ctx.booking.book(
      tenant,
      "corte",
      request("2027-01-04T08:00:00.000Z"),
    );
    const other = await ctx.booking.book(
      tenant,
      "corte",
      request("2027-01-04T09:00:00.000Z", "otra@example.com"),
    );
    const move = (start: string, token = booked.manageToken, id = booked.id) =>
      ctx.booking.rescheduleByAttendee(tenant, id, token, start);

    await expect(
      move("2027-01-04T10:00:00.000Z", "nope"),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
    await expect(
      ctx.booking.rescheduleByAttendee(
        { ...tenant, id: "t2" },
        booked.id,
        booked.manageToken,
        "2027-01-04T10:00:00.000Z",
      ),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
    // Someone else's time, outside opening hours, or the same time.
    for (const taken of [
      "2027-01-04T09:00:00.000Z",
      "2027-01-04T05:00:00.000Z",
      "2027-01-04T08:00:00.000Z",
      "mañana",
    ])
      await expect(move(taken)).rejects.toBeInstanceOf(SlotUnavailableError);

    const moved = await move("2027-01-04T10:00:00.000Z");
    expect(moved.endsAt.toISOString()).toBe("2027-01-04T11:00:00.000Z");
    expect(ctx.notifier.bookingRescheduled).toHaveBeenCalledWith(
      expect.objectContaining({
        previousStartsAt: new Date("2027-01-04T08:00:00.000Z"),
      }),
      { attendee: true, business: true },
    );
    const log = await ctx.repos.activity.listByContact(
      tenant.id,
      moved.contactId ?? "",
      10,
    );
    const entry = log.find((e) => e.action === "booking_rescheduled");
    expect(entry?.detail).toContain("por el cliente");
    expect(entry?.actor).toBeNull();

    // Its slots leave out other people's bookings, not its own.
    const type = await ctx.booking.activeEventType(tenant, "corte");
    const slots = await ctx.booking.attendeeSlots(
      tenant,
      type,
      new Date("2027-01-04T00:00:00+01:00"),
      new Date("2027-01-05T00:00:00+01:00"),
      booked.id,
    );
    const iso = slots.map((s) => s.toISOString());
    expect(iso).toContain("2027-01-04T10:00:00.000Z");
    expect(iso).not.toContain(other.startsAt.toISOString());

    // A hidden service is not moved online.
    await ctx.repos.eventTypes.save({ ...type, active: false });
    await expect(move("2027-01-04T12:00:00.000Z")).rejects.toBeInstanceOf(
      EventTypeUnavailableError,
    );
  });

  it("stops online changes inside the service's notice", async () => {
    const type = await ctx.booking.activeEventType(tenant, "corte");
    // An hour from now, with two hours' notice.
    const soon = {
      id: "soon",
      tenantId: tenant.id,
      eventTypeId: type.id,
      resourceId: tenant.id,
      resourceRequested: false,
      contactId: null,
      startsAt: new Date("2027-01-01T13:00:00Z"),
      endsAt: new Date("2027-01-01T14:00:00Z"),
      status: "confirmed" as const,
      source: "online" as const,
      attendee: { name: "Ana", email: "ana@example.com", phone: null },
      notes: null,
      internalNote: null,
      attendeeTimeZone: "Europe/Madrid",
      manageToken: "tok-soon",
      cancelledAt: null,
      cancelReason: null,
      createdAt: now,
    };
    await ctx.repos.bookings.create(soon);
    await expect(
      ctx.booking.rescheduleByAttendee(
        tenant,
        "soon",
        "tok-soon",
        "2027-01-04T10:00:00.000Z",
      ),
    ).rejects.toMatchObject({ reason: "too_late" });
  });

  it("reminds tomorrow's clients once, and again if the time changes", async () => {
    const type = await ctx.booking.activeEventType(tenant, "corte");
    let n = 0;
    const add = async (startsAt: string, overrides: object = {}) => {
      const start = new Date(startsAt);
      const b = {
        id: `b${++n}`,
        tenantId: tenant.id,
        eventTypeId: type.id,
        resourceId: tenant.id,
        resourceRequested: false,
        contactId: null,
        startsAt: start,
        endsAt: new Date(start.getTime() + 3_600_000),
        status: "confirmed" as const,
        source: "online" as const,
        attendee: { name: "Ana", email: `ana${n}@example.com`, phone: null },
        notes: null,
        internalNote: null,
        attendeeTimeZone: "Europe/Madrid",
        manageToken: `tok-b${n}`,
        cancelledAt: null,
        cancelReason: null,
        createdAt: now,
        ...overrides,
      };
      await ctx.repos.bookings.create(b);
      return b;
    };
    // Now is Friday 1 January, 13:00 in Madrid: tomorrow is Saturday 2.
    const first = await add("2027-01-01T23:00:00Z"); // 00:00 on the 2nd
    const second = await add("2027-01-02T18:00:00Z");
    await add("2027-01-02T20:00:00Z", {
      status: "cancelled",
      cancelledAt: now,
    });
    await add("2027-01-02T21:00:00Z", {
      attendee: { name: "Luis", email: null, phone: "600" },
    });
    await add("2027-01-01T22:00:00Z"); // still today in Madrid
    await add("2027-01-02T23:00:00Z"); // the 3rd
    const restricted = await ctx.repos.contacts.upsertByEmail({
      id: "c-limited",
      tenantId: tenant.id,
      email: "limitada@example.com",
      name: "Limitada",
      phone: null,
      notes: null,
      tags: [],
      marketingConsent: {
        given: false,
        at: null,
        source: null,
      },
      restrictedAt: now,
      createdAt: now,
    } as never);
    await add("2027-01-02T10:00:00Z", { contactId: restricted.id });

    expect(await ctx.booking.sendReminders(tenant)).toEqual({
      sent: 2,
      failed: 0,
    });
    const reminded = vi
      .mocked(ctx.notifier.bookingReminder)
      .mock.calls.map(([d]) => d.booking.id);
    expect(reminded.sort()).toEqual([first.id, second.id].sort());
    expect(await ctx.booking.sendReminders(tenant)).toEqual({
      sent: 0,
      failed: 0,
    });
    // Other businesses are not touched.
    expect(await ctx.booking.sendReminders({ ...tenant, id: "t2" })).toEqual({
      sent: 0,
      failed: 0,
    });

    // Moved to another time tomorrow: reminded of the new one.
    await ctx.repos.bookings.update({
      ...second,
      startsAt: new Date("2027-01-02T16:00:00Z"),
      endsAt: new Date("2027-01-02T17:00:00Z"),
    });
    expect((await ctx.booking.sendReminders(tenant)).sent).toBe(1);

    // A failed email is counted, not marked, and does not stop the rest.
    vi.mocked(ctx.notifier.bookingReminder).mockRejectedValueOnce(
      new Error("down"),
    );
    await add("2027-01-02T12:00:00Z");
    expect(await ctx.booking.sendReminders(tenant)).toEqual({
      sent: 0,
      failed: 1,
    });
    expect(ctx.onNotifyError).toHaveBeenCalled();
    expect((await ctx.booking.sendReminders(tenant)).sent).toBe(1);
  });
});

describe("a salon with several chairs", () => {
  let ctx: ReturnType<typeof setup>;
  const from = new Date("2027-01-04T00:00:00+01:00");
  const to = new Date("2027-01-05T00:00:00+01:00");
  const nine = "2027-01-04T08:00:00.000Z"; // Monday 9:00 in Madrid
  const lucia = {
    ...firstResource(tenant.id, now),
    id: "lucia",
    name: "Lucía",
    kind: "person" as const,
    position: 1,
  };

  beforeEach(async () => {
    ctx = setup();
    await ctx.repos.resources.create(lucia);
    await ctx.eventTypes.create(tenant.id, {
      title: "Corte",
      slug: "corte",
      description: "",
      price: "15 €",
      durationMinutes: 60,
      locationType: "in_person",
      locationValue: "",
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 0,
      minNoticeMinutes: 0,
      maxDaysAhead: 60,
      slotIntervalMinutes: "",
      active: true,
    });
  });

  const type = () => ctx.booking.activeEventType(tenant, "corte");
  const bookAt = (start: string, email: string) =>
    ctx.booking.book(tenant, "corte", request(start, email));

  it("takes two bookings at the same time and refuses a third", async () => {
    // Two clients at the same instant: the database decides, nobody is lost.
    const [a, b] = await Promise.all([
      bookAt(nine, "ana@example.com"),
      bookAt(nine, "bea@example.com"),
    ]);
    expect(new Set([a.resourceId, b.resourceId])).toEqual(
      new Set([tenant.id, "lucia"]),
    );
    await expect(bookAt(nine, "carla@example.com")).rejects.toBeInstanceOf(
      SlotUnavailableError,
    );
    // 9:00 is gone for everyone; the rest of the day is still there.
    const slots = await ctx.booking.slots(tenant, await type(), from, to);
    expect(slots.map((s) => s.toISOString())).not.toContain(nine);
    expect(slots).toHaveLength(7);
  });

  it("offers a time while any chair is free and shares out the work", async () => {
    const first = await bookAt(nine, "ana@example.com");
    expect(first.resourceId).toBe(tenant.id); // tie: lowest position
    const slots = await ctx.booking.slots(tenant, await type(), from, to);
    expect(slots).toHaveLength(8);
    // At 10:00 both are free: the one with fewer bookings that day goes.
    const second = await bookAt("2027-01-04T09:00:00.000Z", "bea@example.com");
    expect(second.resourceId).toBe("lucia");
  });

  it("leaves out a chair on holiday, outside its hours or not doing the service", async () => {
    await ctx.repos.resources.addTimeOff({
      id: "off",
      tenantId: tenant.id,
      resourceId: "lucia",
      startsOn: "2027-01-04",
      endsOn: "2027-01-04",
      note: null,
      createdAt: now,
    });
    await bookAt(nine, "ana@example.com");
    await expect(bookAt(nine, "bea@example.com")).rejects.toBeInstanceOf(
      SlotUnavailableError,
    );
    await ctx.repos.resources.deleteTimeOff(tenant.id, "off");

    // Lucía works afternoons only (Monday 16:00-19:00).
    const afternoons = [[], [{ start: 960, end: 1140 }], [], [], [], [], []];
    await ctx.repos.resources.saveSchedule(tenant.id, "lucia", afternoons);
    await expect(bookAt(nine, "bea@example.com")).rejects.toBeInstanceOf(
      SlotUnavailableError,
    );
    await ctx.repos.resources.saveSchedule(tenant.id, "lucia", null);

    // Lucía only colours: no cuts.
    const colour = await ctx.eventTypes.create(tenant.id, {
      title: "Color",
      slug: "color",
      description: "",
      price: "40 €",
      durationMinutes: 60,
      locationType: "in_person",
      locationValue: "",
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 0,
      minNoticeMinutes: 0,
      maxDaysAhead: 60,
      slotIntervalMinutes: "",
      active: true,
    });
    await ctx.repos.resources.setServices(tenant.id, "lucia", [colour.id]);
    await expect(bookAt(nine, "bea@example.com")).rejects.toBeInstanceOf(
      SlotUnavailableError,
    );
    const booked = await ctx.booking.book(
      tenant,
      "color",
      request(nine, "bea@example.com"),
    );
    expect(booked.resourceId).toBe("lucia");

    // An inactive chair takes nothing new: with Puesto 1 on cuts only, no
    // one is left for colour.
    await ctx.repos.resources.setServices(tenant.id, tenant.id, [
      (await type()).id,
    ]);
    await ctx.repos.resources.update({ ...lucia, active: false });
    const slots = await ctx.booking.slots(
      tenant,
      await ctx.booking.activeEventType(tenant, "color"),
      from,
      to,
    );
    expect(slots).toHaveLength(0);
  });

  it("keeps the chair when moving a booking, or moves to a free one", async () => {
    const ana = await bookAt(nine, "ana@example.com");
    await bookAt("2027-01-04T09:00:00.000Z", "bea@example.com"); // Lucía, 10:00
    // 11:00: both free, Ana keeps her chair even though it is busier.
    const kept = await ctx.booking.reschedule(
      tenant,
      ana.id,
      "2027-01-04T10:00:00.000Z",
      false,
    );
    expect(kept.resourceId).toBe(ana.resourceId);
    // Someone takes Ana's chair at 12:00; moving her there uses Lucía's.
    await ctx.booking.bookByStaff(tenant, {
      eventTypeId: (await type()).id,
      start: "2027-01-04T11:00:00.000Z",
      contact: { name: "Carla", email: "", phone: "600 000 000" },
      notifyAttendee: false,
    });
    const busyChair = (await ctx.repos.bookings.listBusy(tenant.id, from, to))
      .filter((b) => b.start.toISOString() === "2027-01-04T11:00:00.000Z")
      .map((b) => b.resourceId);
    const moved = await ctx.booking.reschedule(
      tenant,
      ana.id,
      "2027-01-04T11:00:00.000Z",
      false,
    );
    expect(busyChair).not.toContain(moved.resourceId);
    expect((await ctx.repos.bookings.findById(ana.id))?.resourceId).toBe(
      moved.resourceId,
    );
  });
});

describe("the team chooses or changes the chair", () => {
  it("books a chosen chair and moves a booking to a free one", async () => {
    const ctx = setup();
    await ctx.repos.resources.create({
      ...firstResource(tenant.id, now),
      id: "lucia",
      name: "Lucía",
      position: 1,
    });
    const type = await ctx.eventTypes.create(tenant.id, {
      title: "Corte",
      slug: "corte",
      description: "",
      price: "15 €",
      durationMinutes: 60,
      locationType: "in_person",
      locationValue: "",
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 0,
      minNoticeMinutes: 0,
      maxDaysAhead: 60,
      slotIntervalMinutes: "",
      active: true,
    });
    const nine = "2027-01-04T08:00:00.000Z";
    const staff = (start: string, resourceId?: string) => ({
      eventTypeId: type.id,
      start,
      resourceId,
      resourceRequested: false,
      contact: { name: "Carla", email: "", phone: "600 000 000" },
      notifyAttendee: false,
    });

    // Lucía at 9:00, chosen by the team even though Puesto 1 is first.
    const first = await ctx.booking.bookByStaff(tenant, staff(nine, "lucia"));
    expect(first.resourceId).toBe("lucia");
    // Her 9:00 is gone; the business still has it (Puesto 1).
    const hers = await ctx.booking.staffSlots(
      tenant,
      type,
      "2027-01-04",
      undefined,
      "lucia",
    );
    expect(hers.map((d) => d.toISOString())).not.toContain(nine);
    const any = await ctx.booking.staffSlots(tenant, type, "2027-01-04");
    expect(any.map((d) => d.toISOString())).toContain(nine);
    await expect(
      ctx.booking.bookByStaff(tenant, staff(nine, "lucia")),
    ).rejects.toBeInstanceOf(SlotUnavailableError);

    // Move it to Puesto 1, the only other one free at 9:00.
    expect(
      (await ctx.booking.resourcesFor(tenant, first.id)).map((r) => r.id),
    ).toEqual([tenant.id]);
    const moved = await ctx.booking.changeResource(tenant, first.id, tenant.id);
    expect(moved.resourceId).toBe(tenant.id);
    expect(
      (
        await ctx.repos.activity.listByContact(
          tenant.id,
          moved.contactId ?? "",
          50,
        )
      )
        .map((a) => a.detail)
        .find((d) => d?.includes(" a Puesto 1")),
    ).toContain("de Lucía a Puesto 1");
    // Now both are taken at 9:00: nowhere to move another booking.
    const second = await ctx.booking.bookByStaff(tenant, staff(nine));
    expect(second.resourceId).toBe("lucia");
    expect(await ctx.booking.resourcesFor(tenant, second.id)).toEqual([]);
    await expect(
      ctx.booking.changeResource(tenant, second.id, tenant.id),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
    // Another business's booking is not found.
    await expect(
      ctx.booking.changeResource({ ...tenant, id: "t2" }, second.id, tenant.id),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
  });
});

describe("clients choosing who attends them", () => {
  let ctx: ReturnType<typeof setup>;
  const choosing: TenantContext = { ...tenant, clientsChooseResource: true };
  const from = new Date("2027-01-04T00:00:00+01:00");
  const to = new Date("2027-01-05T00:00:00+01:00");
  const nine = "2027-01-04T08:00:00.000Z"; // Monday 9:00 in Madrid
  const ten = "2027-01-04T09:00:00.000Z";
  const lucia = {
    ...firstResource(tenant.id, now),
    id: "lucia",
    name: "Lucía",
    kind: "person" as const,
    position: 1,
  };

  beforeEach(async () => {
    ctx = setup();
    await ctx.repos.resources.create(lucia);
    await ctx.eventTypes.create(tenant.id, {
      title: "Corte",
      slug: "corte",
      description: "",
      price: "15 €",
      durationMinutes: 60,
      locationType: "in_person",
      locationValue: "",
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 0,
      minNoticeMinutes: 0,
      maxDaysAhead: 60,
      slotIntervalMinutes: "",
      active: true,
    });
  });
  const type = () => ctx.booking.activeEventType(tenant, "corte");

  it("asks only when the business wants it and more than one does the service", async () => {
    expect(
      (await ctx.booking.choices(choosing, await type())).map((r) => r.name),
    ).toEqual(["Puesto 1", "Lucía"]);
    expect(await ctx.booking.choices(tenant, await type())).toEqual([]);
    await ctx.repos.resources.update({ ...lucia, active: false });
    expect(await ctx.booking.choices(choosing, await type())).toEqual([]);
  });

  it("books with the one picked, keeps them on a new time and names them", async () => {
    // Lucía is busy at 9:00: picking her, 9:00 is not offered.
    await ctx.booking.book(
      choosing,
      "corte",
      request(nine, "bea@example.com"),
      {
        resourceId: "lucia",
      },
    );
    const herSlots = await ctx.booking.slots(
      choosing,
      await type(),
      from,
      to,
      "lucia",
    );
    expect(herSlots.map((s) => s.toISOString())).not.toContain(nine);
    expect(
      (await ctx.booking.slots(choosing, await type(), from, to)).map((s) =>
        s.toISOString(),
      ),
    ).toContain(nine);
    await expect(
      ctx.booking.book(choosing, "corte", request(nine), {
        resourceId: "lucia",
      }),
    ).rejects.toBeInstanceOf(SlotUnavailableError);

    const booked = await ctx.booking.book(choosing, "corte", request(ten), {
      resourceId: "lucia",
    });
    expect(booked.resourceId).toBe("lucia");
    expect(booked.resourceRequested).toBe(true);
    expect(ctx.notifier.bookingCreated).toHaveBeenLastCalledWith(
      expect.objectContaining({ withWhom: "con Lucía" }),
      expect.anything(),
    );

    // Moving it herself: only Lucía's free times, never another chair.
    await ctx.booking.book(
      choosing,
      "corte",
      request("2027-01-04T10:00:00.000Z", "carla@example.com"),
      { resourceId: "lucia" },
    );
    const own = await ctx.booking.attendeeSlots(
      choosing,
      await type(),
      from,
      to,
      booked.id,
    );
    expect(own.map((s) => s.toISOString())).not.toContain(
      "2027-01-04T10:00:00.000Z",
    );
    await expect(
      ctx.booking.rescheduleByAttendee(
        choosing,
        booked.id,
        booked.manageToken,
        "2027-01-04T10:00:00.000Z",
      ),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
    const moved = await ctx.booking.rescheduleByAttendee(
      choosing,
      booked.id,
      booked.manageToken,
      "2027-01-04T11:00:00.000Z",
    );
    expect(moved.resourceId).toBe("lucia");
  });

  it("ignores a pick when the business does not ask, and says no names", async () => {
    const booked = await ctx.booking.book(tenant, "corte", request(nine), {
      resourceId: "lucia",
    });
    expect(booked.resourceRequested).toBe(false);
    expect(ctx.notifier.bookingCreated).toHaveBeenLastCalledWith(
      expect.objectContaining({ withWhom: null }),
      expect.anything(),
    );
    expect(await ctx.booking.withWhom(tenant, booked)).toBe(null);
  });

  it("tells the client when the team changes who attends them", async () => {
    const booked = await ctx.booking.book(choosing, "corte", request(nine));
    const other = booked.resourceId === "lucia" ? tenant.id : "lucia";
    const staff: TenantContext = {
      ...choosing,
      actor: { userId: "u1", name: "Marta" },
    };
    await ctx.booking.changeResource(staff, booked.id, other);
    expect(ctx.notifier.bookingResourceChanged).toHaveBeenCalledOnce();
    // Without names shown, nothing changes for the client: no email.
    const quiet = await ctx.booking.book(
      tenant,
      "corte",
      request(ten, "bea@example.com"),
    );
    await ctx.booking.changeResource(
      { ...tenant, actor: staff.actor },
      quiet.id,
      quiet.resourceId === "lucia" ? tenant.id : "lucia",
    );
    expect(ctx.notifier.bookingResourceChanged).toHaveBeenCalledOnce();
  });
});

describe("a business with one chair", () => {
  it("creates its first resource on first use, once", async () => {
    const ctx = setup();
    const other = { ...tenant, id: "t2", slug: "otro" };
    await ctx.eventTypes.create(other.id, {
      title: "Visita",
      slug: "visita",
      description: "",
      price: "30 €",
      durationMinutes: 60,
      locationType: "in_person",
      locationValue: "",
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 0,
      minNoticeMinutes: 0,
      maxDaysAhead: 60,
      slotIntervalMinutes: "",
      active: true,
    });
    const type = await ctx.booking.activeEventType(other, "visita");
    const from = new Date("2027-01-04T00:00:00+01:00");
    const to = new Date("2027-01-05T00:00:00+01:00");
    await Promise.all([
      ctx.booking.slots(other, type, from, to),
      ctx.booking.slots(other, type, from, to),
    ]);
    expect(await ctx.repos.resources.list("t2")).toEqual([
      firstResource("t2", now),
    ]);
    // Same slots as before resources existed: Mon 9-14 and 16-19.
    expect(await ctx.booking.slots(other, type, from, to)).toHaveLength(8);
  });
});
