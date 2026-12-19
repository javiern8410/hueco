import { describe, expect, it, vi } from "vitest";
import type { Booking } from "../domain/booking";
import type { EventType } from "../domain/event-type";
import { createEmailBookingNotifier } from "./email-booking-notifier";

const tenant = {
  id: "t1",
  name: "Fisio Turia",
  slug: "fisio-turia",
  timeZone: "Europe/Madrid",
  notifyEmail: "hola@fisio.test",
  panelMaxDaysAhead: 90,
};
const eventType = {
  id: "e1",
  tenantId: "t1",
  title: "Sesión",
  slug: "sesion",
  description: null,
  durationMinutes: 60,
  locationType: "phone",
  locationValue: null,
  bufferBeforeMinutes: 0,
  bufferAfterMinutes: 0,
  minNoticeMinutes: 0,
  maxDaysAhead: 30,
  slotIntervalMinutes: null,
  active: true,
  createdAt: new Date("2026-12-01T10:00:00Z"),
} as EventType;
const booking: Booking = {
  id: "b1",
  tenantId: "t1",
  eventTypeId: "e1",
  contactId: "c1",
  startsAt: new Date("2027-01-04T09:00:00Z"),
  endsAt: new Date("2027-01-04T10:00:00Z"),
  status: "confirmed",
  source: "panel",
  attendee: { name: "Carmen", email: null, phone: "600 111 222" },
  notes: null,
  internalNote: "Llamó",
  attendeeTimeZone: "Europe/Madrid",
  manageToken: "tok",
  cancelledAt: null,
  cancelReason: null,
  createdAt: new Date("2026-12-19T10:00:00Z"),
};

function setup() {
  const fetch = vi.fn(async () => new Response("{}", { status: 200 }));
  const notifier = createEmailBookingNotifier({
    apiKey: "test",
    from: "Hueco <hola@hueco.test>",
    appUrl: "https://hueco.test",
    fetch: fetch as unknown as typeof globalThis.fetch,
  });
  const sent = () =>
    fetch.mock.calls.map(
      (call) =>
        JSON.parse(((call as unknown[])[1] as RequestInit).body as string) as {
          to: string[];
          subject: string;
          text: string;
        },
    );
  return { notifier, sent };
}

describe("booking emails for the team's own actions", () => {
  it("tells the business about a booking made in the panel, never the internal note", async () => {
    const { notifier, sent } = setup();
    await notifier.bookingCreated(
      { booking, eventType, tenant },
      { attendee: true, business: true },
    );
    // The client has no email: only the business gets one.
    const [mail, ...rest] = sent();
    expect(rest).toEqual([]);
    expect(mail.to).toEqual(["hola@fisio.test"]);
    expect(mail.subject).toBe("Nueva cita: Sesión · Carmen");
    expect(mail.text).toContain("Se ha creado desde el panel");
    expect(mail.text).toContain("No hemos enviado confirmación al cliente.");
    expect(mail.text).toContain("https://hueco.test/panel/citas/b1");
    expect(mail.text).not.toContain("Llamó");
  });

  it("tells the business and, if asked, the client about a new time", async () => {
    const { notifier, sent } = setup();
    await notifier.bookingRescheduled(
      {
        booking: {
          ...booking,
          attendee: { ...booking.attendee, email: "c@x.test" },
        },
        eventType,
        tenant,
        previousStartsAt: new Date("2027-01-04T08:00:00Z"),
        previousEndsAt: new Date("2027-01-04T09:00:00Z"),
      },
      { attendee: true, business: true },
    );
    const mails = sent();
    expect(mails.map((m) => m.to[0]).sort()).toEqual([
      "c@x.test",
      "hola@fisio.test",
    ]);
    const business = mails.find((m) => m.to[0] === "hola@fisio.test");
    expect(business?.subject).toBe("Cita cambiada: Sesión · Carmen");
    expect(business?.text).toContain("Antes era:");
    expect(business?.text).toContain("Hemos avisado al cliente por correo.");
  });
});
