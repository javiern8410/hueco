import { beforeEach, describe, expect, it, vi } from "vitest";
import { BookingNotFoundError, SlotUnavailableError } from "../domain/booking";
import { createInMemoryRepositories } from "../infrastructure/in-memory-repositories";
import { EventTypeUnavailableError, makeBooking } from "./booking";
import { makeEventTypes } from "./event-types";
import type { BookingNotifier, TenantContext } from "./ports";

const tenant: TenantContext = {
  id: "t1",
  name: "Clínica Sol",
  slug: "clinica-sol",
  timeZone: "Europe/Madrid",
  notifyEmail: "hola@clinica.test",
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
  };
  const onNotifyError = vi.fn();
  const booking = makeBooking({
    ...repos,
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
