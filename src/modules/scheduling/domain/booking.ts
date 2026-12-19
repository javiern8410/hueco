// Domain: pure TypeScript. A confirmed or cancelled appointment.
import { z } from "zod";
import { isValidTimeZone } from "./time";

export type BookingStatus = "confirmed" | "cancelled";

export interface Attendee {
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
}

export interface Booking {
  readonly id: string;
  readonly tenantId: string;
  readonly eventTypeId: string;
  readonly contactId: string | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: BookingStatus;
  readonly attendee: Attendee;
  readonly notes: string | null;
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
