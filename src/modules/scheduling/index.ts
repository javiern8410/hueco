import "server-only";
import { env } from "@/lib/env";
import { makeAvailability } from "./application/availability";
import { makeBooking } from "./application/booking";
import { makeContacts } from "./application/contacts";
import { makeEventTypes } from "./application/event-types";
import {
  drizzleActivityRepository,
  drizzleBookingRepository,
  drizzleContactRepository,
  drizzleEventTypeRepository,
  drizzleScheduleRepository,
} from "./infrastructure/drizzle-repositories";
import {
  createEmailBookingNotifier,
  logBookingNotifier,
  manageUrl,
} from "./infrastructure/email-booking-notifier";

// Composition root: the module's public API. Import from "@/modules/scheduling" only.
// To change database engine, swap the drizzle adapters for others that pass
// application/repositories.contract.ts.

const clock = { now: () => new Date() };
const ids = { next: () => crypto.randomUUID() };

function notifier() {
  const {
    RESEND_API_KEY: apiKey,
    EMAIL_FROM: from,
    NEXT_PUBLIC_APP_URL: appUrl,
  } = env();
  return apiKey
    ? createEmailBookingNotifier({ apiKey, from, appUrl })
    : logBookingNotifier;
}

export const eventTypes = makeEventTypes({
  eventTypes: drizzleEventTypeRepository,
  clock,
  ids,
});

export const availability = makeAvailability({
  schedules: drizzleScheduleRepository,
});

export const contacts = makeContacts({
  contacts: drizzleContactRepository,
  bookings: drizzleBookingRepository,
  activity: drizzleActivityRepository,
  clock,
  ids,
});

let bookingInstance: ReturnType<typeof makeBooking> | undefined;

/** Built on first use so `next build` does not need the environment. */
export function booking() {
  bookingInstance ??= makeBooking({
    eventTypes: drizzleEventTypeRepository,
    schedules: drizzleScheduleRepository,
    bookings: drizzleBookingRepository,
    contacts: drizzleContactRepository,
    activity: drizzleActivityRepository,
    notifier: notifier(),
    clock,
    ids,
    tokens: { next: () => randomToken() },
    onNotifyError: (error) =>
      console.error("[scheduling] notification failed", error),
  });
  return bookingInstance;
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Buffer.from(bytes).toString("base64url");
}

export function bookingManageUrl(bookingId: string, token: string) {
  return manageUrl(env().NEXT_PUBLIC_APP_URL, bookingId, token);
}

export {
  EventTypeUnavailableError,
  InvalidStaffBookingError,
  type StaffBookingField,
  type StaffBookingInput,
} from "./application/booking";
export { EventTypeNotFoundError } from "./application/event-types";
export type {
  BookingListItem,
  BookingScope,
  TenantContext,
} from "./application/ports";
export {
  ACTIVITY_LABELS,
  type ActivityAction,
  type ActivityEntry,
  type Actor,
} from "./domain/activity";
export {
  InvalidScheduleError,
  type ScheduleInput,
  WEEKDAYS,
  type WeeklySchedule,
} from "./domain/availability";
export {
  type Booking,
  type BookingField,
  BookingNotCancellableError,
  BookingNotFoundError,
  type BookingSource,
  BookingStateError,
  type BookingStatus,
  InvalidBookingError,
  MAX_INTERNAL_NOTE_LENGTH,
  SlotUnavailableError,
} from "./domain/booking";
export {
  type Contact,
  type ContactDetails,
  ContactEmailTakenError,
  type ContactField,
  ContactHasPendingBookingsError,
  ContactNotFoundError,
  type ContactSummary,
  ERASED_NAME,
  ErasureNotConfirmedError,
  InvalidMergeError,
  MAX_TAGS,
  type MarketingConsent,
  parseContactDetails,
} from "./domain/contact";
export {
  type EventType,
  type EventTypeField,
  type EventTypeInput,
  InvalidEventTypeError,
  LOCATION_TYPES,
  type LocationType,
} from "./domain/event-type";
export { buildIcs } from "./domain/ics";
export { groupSlotsByDate } from "./domain/slots";
export {
  addDays,
  formatTime,
  isLocalDate,
  isValidTimeZone,
  type LocalDate,
  weekdayOf,
  zonedParts,
  zonedToUtc,
} from "./domain/time";
export { describeLocation } from "./infrastructure/location";
