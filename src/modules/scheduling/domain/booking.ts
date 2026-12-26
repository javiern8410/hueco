// Domain: pure TypeScript. A confirmed or cancelled appointment.
import { z } from "zod";
import { addDays, isValidTimeZone, startOfDay, zonedParts } from "./time";

/** no_show: a past booking the client did not come to. */
export type BookingStatus = "confirmed" | "cancelled" | "no_show";

/** online: the client booked on the public page; panel: the team did. */
export type BookingSource = "online" | "panel";

export interface Attendee {
  readonly name: string;
  /** Null only for bookings the team made for a phone-only client. */
  readonly email: string | null;
  readonly phone: string | null;
}

export interface Booking {
  readonly id: string;
  readonly tenantId: string;
  readonly eventTypeId: string;
  /** The chair, table or professional it takes. */
  readonly resourceId: string;
  /** The client chose it: a new time is looked for with the same one. */
  readonly resourceRequested: boolean;
  readonly contactId: string | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: BookingStatus;
  readonly source: BookingSource;
  readonly attendee: Attendee;
  /** What the client wrote when booking. */
  readonly notes: string | null;
  /** The team's own note. Never shown or sent to the client. */
  readonly internalNote: string | null;
  /** Time zone the attendee booked in, for their emails. */
  readonly attendeeTimeZone: string;
  /** Secret for the attendee's manage link (cancel, add to calendar). */
  readonly manageToken: string;
  readonly cancelledAt: Date | null;
  readonly cancelReason: string | null;
  readonly createdAt: Date;
}

export type BookingField =
  | "name"
  | "email"
  | "phone"
  | "notes"
  | "start"
  | "timeZone";

export class InvalidBookingError extends Error {
  constructor(readonly fields: Partial<Record<BookingField, string>>) {
    super(`Invalid booking: ${Object.keys(fields).join(", ")}`);
    this.name = "InvalidBookingError";
  }
}

export class SlotUnavailableError extends Error {
  constructor() {
    super("The slot is no longer available");
    this.name = "SlotUnavailableError";
  }
}

export class BookingNotFoundError extends Error {
  constructor() {
    super("Booking not found");
    this.name = "BookingNotFoundError";
  }
}

export class BookingNotCancellableError extends Error {
  constructor(readonly reason: "already_cancelled" | "in_the_past") {
    super(`Booking cannot be cancelled: ${reason}`);
    this.name = "BookingNotCancellableError";
  }
}

/** A change the booking's current state does not allow. */
export class BookingStateError extends Error {
  constructor(
    readonly reason:
      | "not_confirmed"
      | "not_no_show"
      | "not_started"
      | "already_started"
      | "in_the_past"
      | "too_late",
  ) {
    super(`Booking state does not allow this: ${reason}`);
    this.name = "BookingStateError";
  }
}

/** Days after the appointment during which the client's link still works. */
export const MANAGE_LINK_DAYS = 30;

export const manageLinkExpired = (booking: Booking, now: Date) =>
  now.getTime() - booking.endsAt.getTime() >
  MANAGE_LINK_DAYS * 24 * 60 * 60 * 1000;

/**
 * The client moves their own booking online until the service's minimum
 * notice; after that, only the business can.
 */
export const attendeeCanChange = (
  booking: Booking,
  minNoticeMinutes: number,
  now: Date,
) =>
  booking.status === "confirmed" &&
  booking.startsAt.getTime() - now.getTime() >
    Math.max(minNoticeMinutes, 0) * 60_000;

/** Tomorrow in the business's time zone: the bookings reminded today. */
export function tomorrowIn(now: Date, timeZone: string) {
  const tomorrow = addDays(zonedParts(now, timeZone).date, 1);
  return {
    from: startOfDay(tomorrow, timeZone),
    to: startOfDay(addDays(tomorrow, 1), timeZone),
  };
}

export const MAX_INTERNAL_NOTE_LENGTH = 2000;

const bookingRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Escribe tu nombre")
    .max(100, "Máximo 100 caracteres"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Revisa el correo electrónico")),
  phone: z
    .string()
    .trim()
    .max(30, "Teléfono demasiado largo")
    .regex(/^[+\d\s().-]*$/, "Revisa el teléfono")
    .transform((value) => value || null),
  notes: z
    .string()
    .trim()
    .max(1000, "Máximo 1000 caracteres")
    .transform((value) => value || null),
  start: z.iso
    .datetime({ offset: true, message: "Elige una hora" })
    .transform((value) => new Date(value)),
  timeZone: z.string().refine(isValidTimeZone, "Zona horaria no válida"),
  // Optional and unticked by default (LSSI-CE art. 21, RGPD art. 7).
  marketingConsent: z.boolean().default(false),
});

export type BookingRequestInput = z.input<typeof bookingRequestSchema>;
export type BookingRequest = z.output<typeof bookingRequestSchema>;

export function parseBookingRequest(
  input: BookingRequestInput,
): BookingRequest {
  const result = bookingRequestSchema.safeParse(input);
  if (!result.success) {
    const fields: Partial<Record<BookingField, string>> = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0] as BookingField;
      fields[key] ??= issue.message;
    }
    throw new InvalidBookingError(fields);
  }
  return result.data;
}

export function cancelBooking(
  booking: Booking,
  now: Date,
  reason: string | null,
): Booking {
  if (booking.status === "cancelled") {
    throw new BookingNotCancellableError("already_cancelled");
  }
  if (booking.startsAt.getTime() <= now.getTime()) {
    throw new BookingNotCancellableError("in_the_past");
  }
  return {
    ...booking,
    status: "cancelled",
    cancelledAt: now,
    cancelReason: reason?.trim().slice(0, 500) || null,
  };
}

/** The client did not come. Only for confirmed bookings that already started. */
export function markNoShow(booking: Booking, now: Date): Booking {
  if (booking.status !== "confirmed")
    throw new BookingStateError("not_confirmed");
  if (booking.startsAt.getTime() > now.getTime())
    throw new BookingStateError("not_started");
  return { ...booking, status: "no_show" };
}

/** Undoes markNoShow: the client did come after all. */
export function markAttended(booking: Booking): Booking {
  if (booking.status !== "no_show") throw new BookingStateError("not_no_show");
  return { ...booking, status: "confirmed" };
}

/** Moves a confirmed booking that has not started to a new start, same length. */
export function rescheduleBooking(
  booking: Booking,
  start: Date,
  now: Date,
): Booking {
  if (booking.status !== "confirmed")
    throw new BookingStateError("not_confirmed");
  if (booking.startsAt.getTime() <= now.getTime())
    throw new BookingStateError("already_started");
  if (start.getTime() <= now.getTime())
    throw new BookingStateError("in_the_past");
  const length = booking.endsAt.getTime() - booking.startsAt.getTime();
  return {
    ...booking,
    startsAt: start,
    endsAt: new Date(start.getTime() + length),
  };
}

/** Trimmed, capped and empty as null. */
export function normalizeInternalNote(note: string): string | null {
  return note.trim().slice(0, MAX_INTERNAL_NOTE_LENGTH) || null;
}
