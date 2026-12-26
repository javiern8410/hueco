import type { ActivityEntry, Actor } from "../domain/activity";
import type { WeeklySchedule } from "../domain/availability";
import type { BlockedRecord } from "../domain/blocking";
import type { Booking } from "../domain/booking";
import type { BusinessActivityEntry } from "../domain/business-activity";
import type { ConsentEvent } from "../domain/consent";
import type {
  Contact,
  ContactDetails,
  ContactSummary,
  MarketingConsent,
} from "../domain/contact";
import type { DateException } from "../domain/date-exceptions";
import type { EventType } from "../domain/event-type";
import type { Resource, ResourceTimeOff } from "../domain/resource";
import type { BusyInterval } from "../domain/slots";
import type { LocalDate } from "../domain/time";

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
  /** Periods that end on or after `from`, in date order. */
  listExceptions(tenantId: string, from: LocalDate): Promise<DateException[]>;
  /** Throws DateExceptionOverlapError if a period of the tenant shares a day. */
  addException(exception: DateException): Promise<void>;
  /** False when the tenant has no such period. */
  deleteException(tenantId: string, id: string): Promise<boolean>;
}

export interface ResourceRepository {
  /** All the tenant's resources, active or not, by position. */
  list(tenantId: string): Promise<Resource[]>;
  /** Insert. Does nothing if the id exists (the first resource, see firstResource). */
  create(resource: Resource): Promise<void>;
  /** Saves name, kind, position and active. */
  update(resource: Resource): Promise<void>;
  /** Deletes it only if no booking ever used it. True when deleted. */
  delete(tenantId: string, id: string): Promise<boolean>;
  /** Resources with hours of their own (the rest follow the business's). */
  listSchedules(
    tenantId: string,
  ): Promise<{ resourceId: string; days: WeeklySchedule["days"] }[]>;
  /** Null: back to the business's hours. Ignored for another tenant's resource. */
  saveSchedule(
    tenantId: string,
    resourceId: string,
    days: WeeklySchedule["days"] | null,
  ): Promise<void>;
  /** Days off that end on or after `from`, in date order. */
  listTimeOff(tenantId: string, from: LocalDate): Promise<ResourceTimeOff[]>;
  addTimeOff(timeOff: ResourceTimeOff): Promise<void>;
  /** False when the tenant has no such period. */
  deleteTimeOff(tenantId: string, id: string): Promise<boolean>;
  /** Which services each resource does. A resource with no rows: all of them. */
  listServiceLinks(
    tenantId: string,
  ): Promise<{ eventTypeId: string; resourceId: string }[]>;
  /**
   * Replaces the services a resource does; none means all. Ignored for another
   * tenant's resource; service ids of another tenant are dropped.
   */
  setServices(
    tenantId: string,
    resourceId: string,
    eventTypeIds: readonly string[],
  ): Promise<void>;
}

export type BookingScope = "upcoming" | "past" | "cancelled";

export interface BookingListItem extends Booking {
  readonly eventTitle: string;
}

export interface BookingRepository {
  /**
   * Stores a confirmed booking atomically. Throws SlotUnavailableError if it
   * overlaps another confirmed booking of its resource (two people, one slot).
   */
  create(booking: Booking): Promise<void>;
  /**
   * Saves the mutable fields: status, cancellation, times, resource and
   * internal note.
   * Throws SlotUnavailableError if new times overlap another confirmed booking.
   */
  update(booking: Booking): Promise<void>;
  /** Unscoped on purpose: the public manage link only knows the id + token. */
  findById(id: string): Promise<Booking | null>;
  findInTenant(tenantId: string, id: string): Promise<Booking | null>;
  /** Confirmed bookings of the tenant that overlap the window. */
  listBusy(
    tenantId: string,
    from: Date,
    to: Date,
  ): Promise<
    (BusyInterval & {
      readonly bookingId: string;
      readonly resourceId: string;
    })[]
  >;
  list(
    tenantId: string,
    options: {
      scope: BookingScope;
      now: Date;
      limit: number;
      /** Only this resource's bookings. */
      resourceId?: string;
    },
  ): Promise<BookingListItem[]>;
  /** Bookings starting in [from, to) that were not cancelled, by start. */
  listBetween(
    tenantId: string,
    from: Date,
    to: Date,
  ): Promise<BookingListItem[]>;
  listByContact(
    tenantId: string,
    contactId: string,
  ): Promise<BookingListItem[]>;
  /**
   * Confirmed bookings with an email that start in [from, to) and have not
   * been reminded for that start time.
   */
  listToRemind(tenantId: string, from: Date, to: Date): Promise<Booking[]>;
  /** Records that the reminder for `startsAt` went out. */
  markReminded(tenantId: string, id: string, startsAt: Date): Promise<void>;
  /** Resources of the tenant that have any booking, in any state. */
  resourcesInUse(tenantId: string): Promise<string[]>;
  /** Confirmed bookings of a resource that have not ended yet. */
  countPendingByResource(
    tenantId: string,
    resourceId: string,
    now: Date,
  ): Promise<number>;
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
  /**
   * Finds the contact by email in the tenant or creates it. Anyone can book
   * with any email, so an existing card only gets a missing phone filled in.
   */
  upsertByEmail(contact: Contact): Promise<Contact>;
  /** Throws ContactEmailTakenError if another contact has the email. */
  create(contact: Contact): Promise<void>;
  /**
   * Atomically: corrects the card, and its bookings where they carry the same
   * old value, and stores `blocked` (what it said before) if there is any.
   * Throws ContactEmailTakenError if another contact has the email.
   */
  update(
    tenantId: string,
    id: string,
    details: ContactDetails,
    blocked: BlockedRecord | null,
  ): Promise<void>;
  list(
    tenantId: string,
    options: ContactListOptions,
  ): Promise<ContactSummary[]>;
  findById(tenantId: string, id: string): Promise<Contact | null>;
  findByEmail(tenantId: string, email: string): Promise<Contact | null>;
  /** Atomically, with the sealed copy of what is replaced (if any). */
  updateNotes(
    tenantId: string,
    id: string,
    notes: string | null,
    blocked: BlockedRecord | null,
  ): Promise<void>;
  /** Every tag in use in the tenant, sorted, with how many contacts carry it. */
  listTags(tenantId: string): Promise<{ tag: string; count: number }[]>;
  setRestricted(tenantId: string, id: string, at: Date | null): Promise<void>;
  setConsent(
    tenantId: string,
    id: string,
    consent: MarketingConsent,
  ): Promise<void>;
  /**
   * Atomically: moves the bookings and activity of `removeId` to `merged.id`,
   * deletes `removeId` and saves `merged` (the combined card).
   */
  merge(
    tenantId: string,
    merged: Contact,
    removeId: string,
    blocked: BlockedRecord,
  ): Promise<void>;
  /**
   * Right to erasure, atomically: strips personal data from the contact's
   * bookings (they stay as anonymous history, with no contact) and deletes
   * the card and its activity. `blocked` keeps the sealed copy. The caller
   * checks there are no pending ones.
   */
  erase(tenantId: string, id: string, blocked: BlockedRecord): Promise<void>;
  /**
   * Cards created before `before` with no booking of any kind since then,
   * leaving out the ones whose use is limited.
   */
  listInactive(
    tenantId: string,
    before: Date,
    limit: number,
  ): Promise<Contact[]>;
}

export interface ConsentRepository {
  record(event: ConsentEvent): Promise<void>;
  /** Newest first. */
  listByContact(tenantId: string, contactId: string): Promise<ConsentEvent[]>;
  /** Unscoped on purpose: the client's link only knows the token. */
  findByToken(token: string): Promise<ConsentEvent | null>;
}

/** Write-only for the app: opening it is a manual, justified operation. */
export interface BlockedDataRepository {
  add(record: BlockedRecord): Promise<void>;
  count(tenantId: string): Promise<number>;
  /**
   * Destroys what is past its date and not on hold, with the bookings left
   * by the erased client. Returns how many records.
   */
  destroyExpired(now: Date): Promise<number>;
}

/** Encrypts the copy of blocked data. */
export interface Sealer {
  seal(plain: string): string;
}

export interface BusinessActivityRepository {
  record(entry: BusinessActivityEntry): Promise<void>;
  /** Newest first. */
  listByTenant(
    tenantId: string,
    limit: number,
  ): Promise<BusinessActivityEntry[]>;
  /** Deletes entries older than `before`, in every business. */
  deleteBefore(before: Date): Promise<number>;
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
  /** Who attends it, when the business tells clients: "con Lucía", "en Sillón 2". */
  readonly withWhom?: string | null;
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
  /** Same time, someone else: only to the client, when names are shown. */
  bookingResourceChanged(
    details: BookingDetails & { readonly withWhom: string },
  ): Promise<void>;
  /** The day before: when, where and the link to change or cancel. */
  bookingReminder(details: BookingDetails): Promise<void>;
  /** Asks the client to confirm they want marketing emails. */
  consentRequested(details: {
    contact: Contact;
    tenant: TenantContext;
    token: string;
  }): Promise<void>;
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
  /**
   * With several resources, clients pick one, and their names reach the
   * client (booking page, emails, calendar file). Absent: false.
   */
  readonly clientsChooseResource?: boolean;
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
