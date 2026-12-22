import { describe, expect, it } from "vitest";
import { InvalidScheduleError, parseSchedule } from "./availability";
import {
  attendeeCanChange,
  type Booking,
  BookingNotCancellableError,
  cancelBooking,
  InvalidBookingError,
  parseBookingRequest,
  tomorrowIn,
} from "./booking";
import { InvalidEventTypeError, parseEventType, slugify } from "./event-type";
import { buildIcs } from "./ics";

const eventInput = {
  title: "Primera visita",
  slug: "",
  description: "",
  price: "30 €",
  durationMinutes: "30",
  locationType: "in_person" as const,
  locationValue: "Calle Mayor 1, Valencia",
  bufferBeforeMinutes: "0",
  bufferAfterMinutes: "10",
  minNoticeMinutes: "120",
  maxDaysAhead: "60",
  slotIntervalMinutes: "",
  active: true,
};

describe("event types", () => {
  it("parses form input and derives the slug", () => {
    const data = parseEventType(eventInput);
    expect(data.slug).toBe("primera-visita");
    expect(data.durationMinutes).toBe(30);
    expect(data.slotIntervalMinutes).toBeNull();
    expect(data.description).toBeNull();
  });

  it("reports field errors in Spanish", () => {
    try {
      parseEventType({ ...eventInput, title: "x", durationMinutes: "2" });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidEventTypeError);
      expect((error as InvalidEventTypeError).fields).toMatchObject({
        title: expect.any(String),
        durationMinutes: "Mínimo 5 minutos",
      });
    }
  });

  it("requires https video links", () => {
    expect(() =>
      parseEventType({
        ...eventInput,
        locationType: "video",
        locationValue: "http://meet",
      }),
    ).toThrow(InvalidEventTypeError);
  });

  it("slugifies Spanish text", () => {
    expect(slugify("Revisión anual (45')")).toBe("revision-anual-45");
  });
});

describe("schedule", () => {
  it("parses ranges and rejects overlaps", () => {
    const schedule = parseSchedule({
      timeZone: "Europe/Madrid",
      days: [
        {
          weekday: 1,
          ranges: [
            { start: "16:00", end: "19:00" },
            { start: "09:00", end: "14:00" },
          ],
        },
      ],
    });
    expect(schedule.days[1]).toEqual([
      { start: 540, end: 840 },
      { start: 960, end: 1140 },
    ]);
    expect(() =>
      parseSchedule({
        timeZone: "Europe/Madrid",
        days: [
          {
            weekday: 1,
            ranges: [
              { start: "09:00", end: "12:00" },
              { start: "11:00", end: "13:00" },
            ],
          },
        ],
      }),
    ).toThrow(InvalidScheduleError);
    expect(() => parseSchedule({ timeZone: "Mars/Base", days: [] })).toThrow(
      InvalidScheduleError,
    );
  });
});

describe("bookings", () => {
  const request = {
    name: "Ana López",
    email: " Ana@Example.com ",
    phone: "",
    notes: "",
    start: "2027-01-04T08:00:00.000Z",
    timeZone: "Europe/Madrid",
  };

  it("normalises the request", () => {
    const parsed = parseBookingRequest(request);
    expect(parsed.email).toBe("ana@example.com");
    expect(parsed.phone).toBeNull();
    expect(parsed.start.toISOString()).toBe("2027-01-04T08:00:00.000Z");
  });

  it("rejects bad input", () => {
    expect(() =>
      parseBookingRequest({ ...request, email: "nope", start: "mañana" }),
    ).toThrow(InvalidBookingError);
  });

  it("cancels future bookings only, once", () => {
    const booking = {
      status: "confirmed",
      startsAt: new Date("2027-01-04T08:00:00Z"),
    } as Booking;
    const cancelled = cancelBooking(
      booking,
      new Date("2027-01-01T00:00:00Z"),
      "  Me surge un viaje ",
    );
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.cancelReason).toBe("Me surge un viaje");
    expect(() =>
      cancelBooking(cancelled, new Date("2027-01-01T00:00:00Z"), null),
    ).toThrow(BookingNotCancellableError);
    expect(() =>
      cancelBooking(booking, new Date("2027-01-05T00:00:00Z"), null),
    ).toThrow(BookingNotCancellableError);
  });
});

describe("ics", () => {
  it("builds a valid calendar file", () => {
    const ics = buildIcs({
      uid: "b1@agenda",
      start: new Date("2027-01-04T08:00:00Z"),
      end: new Date("2027-01-04T08:30:00Z"),
      summary: "Primera visita",
      location: "Calle Mayor 1, Valencia",
      organizerName: "Clínica Sol",
      now: new Date("2027-01-01T00:00:00Z"),
    });
    expect(ics).toContain("DTSTART:20270104T080000Z");
    expect(ics).toContain("LOCATION:Calle Mayor 1\\, Valencia");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("keeps a business's text inside its own property", () => {
    const ics = buildIcs({
      uid: "b2@agenda",
      start: new Date("2027-01-04T08:00:00Z"),
      end: new Date("2027-01-04T08:30:00Z"),
      summary: "Visita",
      location: "Calle Mayor 1\rATTENDEE:mailto:x@example.com\u0007",
      description: "Trae\r\nel informe\nfirmado",
      organizerName: "Clínica Sol",
      now: new Date("2027-01-01T00:00:00Z"),
    });
    const lines = ics.split("\r\n");
    expect(lines.some((line) => line.startsWith("ATTENDEE"))).toBe(false);
    // biome-ignore lint/suspicious/noControlCharactersInRegex: checking none is left
    expect(ics).not.toMatch(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/);
    expect(ics).toContain(
      "LOCATION:Calle Mayor 1\\nATTENDEE:mailto:x@example.com",
    );
    expect(ics).toContain("DESCRIPTION:Trae\\nel informe\\nfirmado");
    expect(ics.replace(/\r\n/g, "")).not.toContain("\r");
  });
});

describe("client changes and reminders", () => {
  const booking = {
    status: "confirmed",
    startsAt: new Date("2027-01-04T10:00:00Z"),
  } as Booking;

  it("lets the client change it until the notice", () => {
    expect(
      attendeeCanChange(booking, 120, new Date("2027-01-04T07:59:00Z")),
    ).toBe(true);
    expect(
      attendeeCanChange(booking, 120, new Date("2027-01-04T08:00:00Z")),
    ).toBe(false);
    expect(
      attendeeCanChange(booking, 0, new Date("2027-01-04T10:00:00Z")),
    ).toBe(false);
    expect(
      attendeeCanChange(
        { ...booking, status: "cancelled" },
        0,
        new Date("2027-01-01T00:00:00Z"),
      ),
    ).toBe(false);
  });

  it("takes tomorrow in the business's time zone, also when the clocks change", () => {
    const madrid = tomorrowIn(
      new Date("2027-01-01T23:30:00Z"),
      "Europe/Madrid",
    );
    // 00:30 on the 2nd in Madrid: tomorrow is the 3rd.
    expect(madrid.from.toISOString()).toBe("2027-01-02T23:00:00.000Z");
    expect(madrid.to.toISOString()).toBe("2027-01-03T23:00:00.000Z");
    // The 28th of March 2027 has 23 hours in Madrid.
    const spring = tomorrowIn(
      new Date("2027-03-27T12:00:00Z"),
      "Europe/Madrid",
    );
    expect(spring.from.toISOString()).toBe("2027-03-27T23:00:00.000Z");
    expect(spring.to.toISOString()).toBe("2027-03-28T22:00:00.000Z");
    const canary = tomorrowIn(
      new Date("2027-01-01T12:00:00Z"),
      "Atlantic/Canary",
    );
    expect(canary.from.toISOString()).toBe("2027-01-02T00:00:00.000Z");
  });
});
