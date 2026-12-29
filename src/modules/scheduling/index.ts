import "server-only";
import { sendEmail } from "@/lib/email";
import { blockedDataKey, env } from "@/lib/env";
import { seal } from "@/lib/sealed";
import { makeAvailability } from "./application/availability";
import { makeBooking } from "./application/booking";
import { makeConsent } from "./application/consent";
import { makeContacts } from "./application/contacts";
import { makeEventTypes } from "./application/event-types";
import { makeResources } from "./application/resources";
import {
  drizzleActivityRepository,
  drizzleBlockedDataRepository,
  drizzleBookingRepository,
  drizzleBusinessActivityRepository,
  drizzleConsentRepository,
  drizzleContactRepository,
  drizzleEventTypeRepository,
  drizzleResourceRepository,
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

const sealer = { seal: (plain: string) => seal(blockedDataKey(), plain) };
const tokens = { next: () => randomToken() };

const notifier = () =>
  env().RESEND_API_KEY
    ? createEmailBookingNotifier({
        appUrl: env().NEXT_PUBLIC_APP_URL,
        send: sendEmail,
      })
    : logBookingNotifier;

export const eventTypes = makeEventTypes({
  eventTypes: drizzleEventTypeRepository,
  clock,
  ids,
});

export const availability = makeAvailability({
  schedules: drizzleScheduleRepository,
  bookings: drizzleBookingRepository,
  clock,
  ids,
});

/** Chairs, tables and professionals, each with its own agenda. */
export const resources = makeResources({
  resources: drizzleResourceRepository,
  bookings: drizzleBookingRepository,
  businessActivity: drizzleBusinessActivityRepository,
  clock,
  ids,
});

export const contacts = makeContacts({
  contacts: drizzleContactRepository,
  bookings: drizzleBookingRepository,
  activity: drizzleActivityRepository,
  businessActivity: drizzleBusinessActivityRepository,
  consents: drizzleConsentRepository,
  blocked: drizzleBlockedDataRepository,
  sealer,
  clock,
  ids,
});

let consentInstance: ReturnType<typeof makeConsent> | undefined;

/** Consent to marketing emails: asked, confirmed by email, withdrawn. */
export function consent() {
  consentInstance ??= makeConsent({
    contacts: drizzleContactRepository,
    consents: drizzleConsentRepository,
    activity: drizzleActivityRepository,
    notifier: notifier(),
    clock,
    ids,
    tokens,
  });
  return consentInstance;
}

let bookingInstance: ReturnType<typeof makeBooking> | undefined;

/** Built on first use so `next build` does not need the environment. */
export function booking() {
  bookingInstance ??= makeBooking({
    eventTypes: drizzleEventTypeRepository,
    schedules: drizzleScheduleRepository,
    resources: drizzleResourceRepository,
    bookings: drizzleBookingRepository,
    contacts: drizzleContactRepository,
    activity: drizzleActivityRepository,
    consents: drizzleConsentRepository,
    blocked: drizzleBlockedDataRepository,
    sealer,
    notifier: notifier(),
    clock,
    ids,
    tokens,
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
export type { ResourceView } from "./application/resources";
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
  attendeeCanChange,
  type Booking,
  type BookingField,
  BookingNotCancellableError,
  BookingNotFoundError,
  type BookingSource,
  BookingStateError,
  type BookingStatus,
  InvalidBookingError,
  MANAGE_LINK_DAYS,
  MAX_INTERNAL_NOTE_LENGTH,
  SlotUnavailableError,
} from "./domain/booking";
export {
  BUSINESS_ACTIVITY_LABELS,
  type BusinessActivityEntry,
} from "./domain/business-activity";
export {
  CONSENT_REQUEST_DAYS,
  type ConsentEvent,
  ConsentLinkError,
  ConsentRequestError,
  consentText,
  requestExpired,
} from "./domain/consent";
export {
  type Contact,
  type ContactDetails,
  ContactEmailTakenError,
  type ContactField,
  ContactHasPendingBookingsError,
  ContactNotFoundError,
  ContactRestrictedError,
  type ContactSummary,
  ERASED_NAME,
  ErasureNotConfirmedError,
  InvalidMergeError,
  MAX_TAGS,
  type MarketingConsent,
  parseContactDetails,
} from "./domain/contact";
export {
  type DateException,
  DateExceptionNotFoundError,
  DateExceptionOverlapError,
  MAX_NOTE_LENGTH as MAX_EXCEPTION_NOTE_LENGTH,
} from "./domain/date-exceptions";
export {
  type EventType,
  type EventTypeField,
  type EventTypeInput,
  InvalidEventTypeError,
  LOCATION_TYPES,
  type LocationType,
  RESERVED_EVENT_SLUGS,
} from "./domain/event-type";
export { buildIcs } from "./domain/ics";
export {
  InvalidResourceError,
  InvalidTimeOffError,
  LastResourceError,
  MAX_RESOURCE_NAME,
  MAX_TIME_OFF_NOTE,
  type Resource,
  type ResourceField,
  type ResourceKind,
  ResourceNotFoundError,
  whomPhrase,
} from "./domain/resource";
export { groupSlotsByDate } from "./domain/slots";
export {
  addDays,
  formatTime,
  isLocalDate,
  isValidTimeZone,
  type LocalDate,
  startOfDay,
  weekdayOf,
  zonedParts,
  zonedToUtc,
} from "./domain/time";
export { describeLocation } from "./infrastructure/location";
