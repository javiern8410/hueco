import { describe, expect, it } from "vitest";
import { type EmailMessage, renderEmail } from "@/lib/email";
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
  price: "30 €",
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
  resourceId: "t1",
  resourceRequested: false,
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
  const mails: (EmailMessage & { text: string })[] = [];
  const notifier = createEmailBookingNotifier({
    appUrl: "https://guardahora.test",
    send: async (message) => {
      mails.push({ ...message, ...renderEmail(message) });
    },
  });
  return { notifier, sent: () => mails };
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
    expect(mail.to).toBe("hola@fisio.test");
    expect(mail.subject).toBe("Nueva cita");
    expect(mail.text).toContain("Se ha creado desde el panel");
    expect(mail.text).toContain("No hemos enviado confirmación al cliente.");
    expect(mail.text).toContain("https://guardahora.test/panel/citas/b1");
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
        // Moved by the team in the panel.
        tenant: { ...tenant, actor: { userId: "u1", name: "Rosa" } },
        previousStartsAt: new Date("2027-01-04T08:00:00Z"),
        previousEndsAt: new Date("2027-01-04T09:00:00Z"),
      },
      { attendee: true, business: true },
    );
    const mails = sent();
    expect(mails.map((m) => m.to).sort()).toEqual([
      "c@x.test",
      "hola@fisio.test",
    ]);
    const business = mails.find((m) => m.to === "hola@fisio.test");
    expect(business?.subject).toBe("Cita cambiada");
    expect(business?.text).toContain("Antes era:");
    expect(business?.text).toContain("Hemos avisado al cliente por correo.");
  });

  it("says who attends the client when the business shows it", async () => {
    const { notifier, sent } = setup();
    const withEmail = {
      ...booking,
      attendee: { ...booking.attendee, email: "c@x.test" },
    };
    await notifier.bookingCreated(
      { booking: withEmail, eventType, tenant, withWhom: "con Lucía" },
      { attendee: true, business: true },
    );
    await notifier.bookingReminder({
      booking: withEmail,
      eventType,
      tenant,
      withWhom: "en Sillón 2",
    });
    await notifier.bookingResourceChanged({
      booking: withEmail,
      eventType,
      tenant: { ...tenant, actor: { userId: "u1", name: "Rosa" } },
      withWhom: "con Marcos",
    });
    const [client, business, reminder, changed] = sent();
    expect(client.text).toContain("Con Lucía.");
    expect(business.text).toContain("Con Lucía.");
    expect(reminder.text).toContain("En Sillón 2.");
    expect(changed.to).toBe("c@x.test");
    expect(changed.text).toContain("ha cambiado quién te atiende");
    expect(changed.text).toContain("Con Marcos.");
  });

  it("keeps contact details, comments and reasons out of the business's inbox", async () => {
    const { notifier, sent } = setup();
    const online: Booking = {
      ...booking,
      source: "online",
      attendee: { name: "Carmen", email: "c@x.test", phone: "600 111 222" },
      notes: "Tengo una hernia",
      cancelReason: "Me operan",
    };
    const all = { attendee: true, business: true };
    await notifier.bookingCreated({ booking: online, eventType, tenant }, all);
    await notifier.bookingCancelled(
      { booking: online, eventType, tenant },
      all,
    );
    const business = sent().filter((m) => m.to === "hola@fisio.test");
    expect(business).toHaveLength(2);
    for (const secret of [
      "Carmen",
      "c@x.test",
      "600 111 222",
      "hernia",
      "operan",
    ])
      expect(JSON.stringify(business)).not.toContain(secret);
    const client = sent().filter((m) => m.to === "c@x.test");
    for (const mail of client) {
      expect(mail.subject).not.toContain("Sesión");
      expect(mail.text).toContain(
        "https://guardahora.test/fisio-turia/privacidad",
      );
      expect(mail.text).not.toContain("operan");
    }
  });

  it("puts no text the booker typed in emails to an address nobody confirmed", async () => {
    const { notifier, sent } = setup();
    const online: Booking = {
      ...booking,
      source: "online",
      attendee: {
        name: "Gana un premio en evil.example",
        email: "c@x.test",
        phone: null,
      },
    };
    const ctx = { booking: online, eventType, tenant };
    await notifier.bookingCreated(ctx, { attendee: true, business: false });
    await notifier.bookingRescheduled(
      {
        ...ctx,
        previousStartsAt: booking.startsAt,
        previousEndsAt: booking.endsAt,
      },
      { attendee: true, business: false },
    );
    await notifier.bookingCancelled(ctx, { attendee: true, business: false });
    await notifier.bookingReminder(ctx);
    const client = sent().filter((m) => m.to === "c@x.test");
    expect(client.length).toBeGreaterThanOrEqual(4);
    for (const mail of client) {
      expect(mail.text).not.toContain("evil.example");
      expect(mail.text).toContain("Hola:");
    }
  });

  it("reminds the client only, without notes, and says who moved a booking", async () => {
    const { notifier, sent } = setup();
    const online = {
      ...booking,
      source: "online" as const,
      attendee: { name: "Carmen", email: "c@x.test", phone: null },
      notes: "Me operan pronto",
    };
    await notifier.bookingReminder({ booking: online, eventType, tenant });
    expect(sent()).toHaveLength(1);
    const [reminder] = sent();
    expect(reminder.to).toBe("c@x.test");
    expect(reminder.subject).toBe(
      "Recordatorio: tu cita de mañana con Fisio Turia",
    );
    expect(reminder.text).toContain("https://guardahora.test/reserva/b1?t=tok");
    expect(reminder.text).toContain("cambia la hora o cancela");
    expect(reminder.text).not.toContain("operan");
    // Nobody to remind without an address.
    await notifier.bookingReminder({ booking, eventType, tenant });
    expect(sent()).toHaveLength(1);

    const moved = {
      booking: online,
      eventType,
      tenant,
      previousStartsAt: new Date("2027-01-03T09:00:00Z"),
      previousEndsAt: new Date("2027-01-03T10:00:00Z"),
    };
    await notifier.bookingRescheduled(moved, {
      attendee: true,
      business: true,
    });
    const [toClient, toBusiness] = sent().slice(1);
    expect(toClient.text).toContain("Has cambiado la hora de tu cita");
    expect(toBusiness.text).toContain("El cliente ha cambiado la hora");
    expect(toBusiness.text).not.toContain("Carmen");
  });
});
