import type { ActivityEntry, Actor } from "../domain/activity";
import type { WeeklySchedule } from "../domain/availability";
import type { Booking } from "../domain/booking";
import type {
  Contact,
  ContactDetails,
  ContactSummary,
  MarketingConsent,
} from "../domain/contact";
import type { EventType } from "../domain/event-type";
import type { BusyInterval } from "../domain/slots";

// Driven ports: implemented in infrastructure/, injected in index.ts.
// Every method is scoped by tenantId: a tenant never reads another's data.

export interface EventTypeRepository {
  listByTenant(tenantId: string): Promise<EventType[]>;
  findById(tenantId: string, id: string): Promise<EventType | null>;
  findBySlug(tenantId: string, slug: string): Promise<EventType | null>;
  /** Insert or update. */
  save(eventType: EventType): Promise<void>;
  slugTaken(
    tenantId: string,
    slug: string,
    exceptId?: string,
  ): Promise<boolean>;
  delete(tenantId: string, id: string): Promise<void>;
}

export interface ScheduleRepository {
  find(tenantId: string): Promise<WeeklySchedule | null>;
  save(tenantId: string, schedule: WeeklySchedule): Promise<void>;
}

export type BookingScope = "upcoming" | "past" | "cancelled";

export interface BookingListItem extends Booking {
  readonly eventTitle: string;
}

export interface BookingRepository {
  /**
   * Stores a confirmed booking atomically. Throws SlotUnavailableError if it
   * overlaps another confirmed booking of the tenant (two people, one slot).
   */
  create(booking: Booking): Promise<void>;
  /**
   * Saves the mutable fields: status, cancellation, times and internal note.
   * Throws SlotUnavailableError if new times overlap another confirmed booking.
   */
  update(booking: Booking): Promise<void>;
  /** Unscoped on purpose: the public manage link only knows the id + token. */
  findById(id: string): Promise<Booking | null>;
  findInTenant(tenantId: string, id: string): Promise<Booking | null>;
  /** Confirmed bookings that overlap the window. */
  listBusy(
    tenantId: string,
    from: Date,
    to: Date,
  ): Promise<(BusyInterval & { readonly bookingId: string })[]>;
  list(
    tenantId: string,
    options: { scope: BookingScope; now: Date; limit: number },
  ): Promise<BookingListItem[]>;
  listByContact(
    tenantId: string,
    contactId: string,
  ): Promise<BookingListItem[]>;
  /** Confirmed bookings of a service that have not ended yet. */
  countPending(
    tenantId: string,
    eventTypeId: string,
    now: Date,
  ): Promise<number>;
}

export interface ContactListOptions {
  /** Matches name, email or phone, as typed (no wildcards). */
  search?: string;
  /** Exact tag, case-insensitive. */
  tag?: string;
  now: Date;
  limit: number;
}

export interface ContactRepository {
  /** Finds the contact by email in the tenant, creating or refreshing it. */
  upsertByEmail(contact: Contact): Promise<Contact>;
  /** Throws ContactEmailTakenError if another contact has the email. */
  create(contact: Contact): Promise<void>;
  /** Throws ContactEmailTakenError if another contact has the email. */
  update(tenantId: string, id: string, details: ContactDetails): Promise<void>;
  list(
    tenantId: string,
    options: ContactListOptions,
  ): Promise<ContactSummary[]>;
  findById(tenantId: string, id: string): Promise<Contact | null>;
  findByEmail(tenantId: string, email: string): Promise<Contact | null>;
  updateNotes(
    tenantId: string,
    id: string,
    notes: string | null,
  ): Promise<void>;
  /** Every tag in use in the tenant, sorted, with how many contacts carry it. */
  listTags(tenantId: string): Promise<{ tag: string; count: number }[]>;
  setConsent(
    tenantId: string,
    id: string,
    consent: MarketingConsent,
  ): Promise<void>;
  /**
   * Atomically: moves the bookings and activity of `removeId` to `merged.id`,
   * deletes `removeId` and saves `merged` (the combined card).
   */
  merge(tenantId: string, merged: Contact, removeId: string): Promise<void>;
  /**
   * Right to erasure, atomically: strips personal data from the contact's
   * bookings (they stay as anonymous history, with no contact) and deletes
   * the card and its activity. The caller checks there are no pending ones.
   */
  erase(tenantId: string, id: string): Promise<void>;
}

export interface ActivityRepository {
  record(entry: ActivityEntry): Promise<void>;
  /** Newest first. */
  listByContact(
    tenantId: string,
    contactId: string,
    limit: number,
  ): Promise<ActivityEntry[]>;
}

export interface BookingDetails {
  readonly booking: Booking;
  readonly eventType: EventType;
  readonly tenant: TenantContext;
}

/** Who gets the email. An attendee without an email address gets none. */
export interface NoticeAudience {
  readonly attendee: boolean;
  readonly business: boolean;
}

export interface RescheduleDetails extends BookingDetails {
  readonly previousStartsAt: Date;
  readonly previousEndsAt: Date;
}

/** Emails to the attendee and the business. Best effort. */
export interface BookingNotifier {
  bookingCreated(
    details: BookingDetails,
    audience: NoticeAudience,
  ): Promise<void>;
  bookingCancelled(
    details: BookingDetails,
    audience: NoticeAudience,
  ): Promise<void>;
  bookingRescheduled(
    details: RescheduleDetails,
    audience: NoticeAudience,
  ): Promise<void>;
}

/** What scheduling needs to know about the tenant (owned by the tenancy module). */
export interface TenantContext {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly timeZone: string;
  /** Where the business gets its notices. */
  readonly notifyEmail: string | null;
  /** How many days ahead the team can book from the panel. */
  readonly panelMaxDaysAhead: number;
  /** Who is acting, for the activity log. Absent: the client or the system. */
  readonly actor?: Actor | null;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}

/** Unguessable secret for links sent by email. */
export interface TokenGenerator {
  next(): string;
}
