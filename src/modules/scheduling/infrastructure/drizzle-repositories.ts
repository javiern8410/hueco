import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  max,
  min,
  ne,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
  blockedRecords,
  bookings,
  businessActivity,
  consentEvents,
  contactActivity,
  contacts,
  eventTypeResources,
  eventTypes,
  resourceSchedules,
  resources,
  resourceTimeOff,
  scheduleExceptions,
  schedules,
} from "@/db/schema";
import type {
  ActivityRepository,
  BlockedDataRepository,
  BookingListItem,
  BookingRepository,
  BusinessActivityRepository,
  ConsentRepository,
  ContactRepository,
  EventTypeRepository,
  ResourceRepository,
  ScheduleRepository,
} from "../application/ports";
import type { ActivityEntry } from "../domain/activity";
import {
  type Booking,
  BookingStateError,
  SlotUnavailableError,
} from "../domain/booking";
import type { BusinessAction } from "../domain/business-activity";
import {
  type Contact,
  ContactEmailTakenError,
  ERASED_NAME,
} from "../domain/contact";
import { DateExceptionOverlapError } from "../domain/date-exceptions";
import type { EventType } from "../domain/event-type";
import type { Resource } from "../domain/resource";

// ─── Event types ────────────────────────────────────────────────────────────

const toEventType = (row: typeof eventTypes.$inferSelect): EventType => ({
  id: row.id,
  tenantId: row.tenantId,
  title: row.title,
  slug: row.slug,
  description: row.description,
  price: row.price,
  durationMinutes: row.durationMinutes,
  locationType: row.locationType,
  locationValue: row.locationValue,
  bufferBeforeMinutes: row.bufferBeforeMinutes,
  bufferAfterMinutes: row.bufferAfterMinutes,
  minNoticeMinutes: row.minNoticeMinutes,
  maxDaysAhead: row.maxDaysAhead,
  slotIntervalMinutes: row.slotIntervalMinutes,
  active: row.active,
  createdAt: row.createdAt,
});

export const drizzleEventTypeRepository: EventTypeRepository = {
  async listByTenant(tenantId) {
    const rows = await db()
      .select()
      .from(eventTypes)
      .where(eq(eventTypes.tenantId, tenantId))
      .orderBy(asc(eventTypes.createdAt));
    return rows.map(toEventType);
  },
  async findById(tenantId, id) {
    const [row] = await db()
      .select()
      .from(eventTypes)
      .where(and(eq(eventTypes.tenantId, tenantId), eq(eventTypes.id, id)))
      .limit(1);
    return row ? toEventType(row) : null;
  },
  async findBySlug(tenantId, slug) {
    const [row] = await db()
      .select()
      .from(eventTypes)
      .where(and(eq(eventTypes.tenantId, tenantId), eq(eventTypes.slug, slug)))
      .limit(1);
    return row ? toEventType(row) : null;
  },
  async save(eventType) {
    const { id: _id, tenantId, createdAt: _createdAt, ...values } = eventType;
    await db()
      .insert(eventTypes)
      .values(eventType)
      .onConflictDoUpdate({
        target: eventTypes.id,
        set: values,
        setWhere: eq(eventTypes.tenantId, tenantId),
      });
  },
  async slugTaken(tenantId, slug, exceptId) {
    const rows = await db()
      .select({ id: eventTypes.id })
      .from(eventTypes)
      .where(
        and(
          eq(eventTypes.tenantId, tenantId),
          eq(eventTypes.slug, slug),
          exceptId ? ne(eventTypes.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return rows.length > 0;
  },
  async delete(tenantId, id) {
    const inUse = await db()
      .select({ id: bookings.id })
      .from(bookings)
      .where(and(eq(bookings.tenantId, tenantId), eq(bookings.eventTypeId, id)))
      .limit(1);
    if (inUse.length > 0) {
      // Keep history: a service with bookings is archived instead of deleted.
      await db()
        .update(eventTypes)
        .set({ active: false })
        .where(and(eq(eventTypes.tenantId, tenantId), eq(eventTypes.id, id)));
      return;
    }
    await db()
      .delete(eventTypes)
      .where(and(eq(eventTypes.tenantId, tenantId), eq(eventTypes.id, id)));
  },
};

// ─── Schedules ──────────────────────────────────────────────────────────────

export const drizzleScheduleRepository: ScheduleRepository = {
  async find(tenantId) {
    const [row] = await db()
      .select()
      .from(schedules)
      .where(eq(schedules.tenantId, tenantId))
      .limit(1);
    return row ? { timeZone: row.timeZone, days: row.days } : null;
  },
  async save(tenantId, schedule) {
    const values = {
      timeZone: schedule.timeZone,
      days: schedule.days.map((ranges) =>
        ranges.map((r) => ({ start: r.start, end: r.end })),
      ),
    };
    await db()
      .insert(schedules)
      .values({ tenantId, ...values })
      .onConflictDoUpdate({ target: schedules.tenantId, set: values });
  },
  async listExceptions(tenantId, from) {
    const rows = await db()
      .select()
      .from(scheduleExceptions)
      .where(
        and(
          eq(scheduleExceptions.tenantId, tenantId),
          gte(scheduleExceptions.endsOn, from),
        ),
      )
      .orderBy(asc(scheduleExceptions.startsOn));
    return rows.map((row) => ({ ...row }));
  },
  async addException(exception) {
    try {
      await db()
        .insert(scheduleExceptions)
        .values({
          ...exception,
          ranges: exception.ranges.map((r) => ({ start: r.start, end: r.end })),
        });
    } catch (error) {
      // schedule_exceptions_no_overlap (0011).
      if (isOverlap(error)) throw new DateExceptionOverlapError();
      throw error;
    }
  },
  async deleteException(tenantId, id) {
    const rows = await db()
      .delete(scheduleExceptions)
      .where(
        and(
          eq(scheduleExceptions.tenantId, tenantId),
          eq(scheduleExceptions.id, id),
        ),
      )
      .returning({ id: scheduleExceptions.id });
    return rows.length > 0;
  },
};

// ─── Resources ──────────────────────────────────────────────────────────────

const toResource = (row: typeof resources.$inferSelect): Resource => ({
  id: row.id,
  tenantId: row.tenantId,
  name: row.name,
  kind: row.kind,
  position: row.position,
  active: row.active,
  createdAt: row.createdAt,
});

export const drizzleResourceRepository: ResourceRepository = {
  async list(tenantId) {
    const rows = await db()
      .select()
      .from(resources)
      .where(eq(resources.tenantId, tenantId))
      .orderBy(asc(resources.position), asc(resources.createdAt));
    return rows.map(toResource);
  },
  async create(resource) {
    await db().insert(resources).values(resource).onConflictDoNothing();
  },
  async update(resource) {
    await db()
      .update(resources)
      .set({
        name: resource.name,
        kind: resource.kind,
        position: resource.position,
        active: resource.active,
      })
      .where(
        and(
          eq(resources.tenantId, resource.tenantId),
          eq(resources.id, resource.id),
        ),
      );
  },
  async delete(tenantId, id) {
    const rows = await db()
      .delete(resources)
      .where(
        and(
          eq(resources.tenantId, tenantId),
          eq(resources.id, id),
          notExists(
            db()
              .select({ id: bookings.id })
              .from(bookings)
              .where(eq(bookings.resourceId, resources.id)),
          ),
        ),
      )
      .returning({ id: resources.id });
    return rows.length > 0;
  },
  async listSchedules(tenantId) {
    return db()
      .select({
        resourceId: resourceSchedules.resourceId,
        days: resourceSchedules.days,
      })
      .from(resourceSchedules)
      .where(eq(resourceSchedules.tenantId, tenantId));
  },
  async saveSchedule(tenantId, resourceId, days) {
    if (!days) {
      await db()
        .delete(resourceSchedules)
        .where(
          and(
            eq(resourceSchedules.tenantId, tenantId),
            eq(resourceSchedules.resourceId, resourceId),
          ),
        );
      return;
    }
    const values = {
      days: days.map((ranges) =>
        ranges.map((r) => ({ start: r.start, end: r.end })),
      ),
    };
    // Through the tenant's own resource only: no row for another's.
    const [owned] = await db()
      .select({ id: resources.id })
      .from(resources)
      .where(
        and(eq(resources.tenantId, tenantId), eq(resources.id, resourceId)),
      );
    if (!owned) return;
    await db()
      .insert(resourceSchedules)
      .values({ resourceId, tenantId, ...values })
      .onConflictDoUpdate({
        target: resourceSchedules.resourceId,
        set: values,
        setWhere: eq(resourceSchedules.tenantId, tenantId),
      });
  },
  async listTimeOff(tenantId, from) {
    const rows = await db()
      .select()
      .from(resourceTimeOff)
      .where(
        and(
          eq(resourceTimeOff.tenantId, tenantId),
          gte(resourceTimeOff.endsOn, from),
        ),
      )
      .orderBy(asc(resourceTimeOff.startsOn));
    return rows.map((row) => ({ ...row }));
  },
  async addTimeOff(timeOff) {
    // The tenant-checked foreign key rejects another tenant's resource.
    await db().insert(resourceTimeOff).values(timeOff);
  },
  async deleteTimeOff(tenantId, id) {
    const rows = await db()
      .delete(resourceTimeOff)
      .where(
        and(eq(resourceTimeOff.tenantId, tenantId), eq(resourceTimeOff.id, id)),
      )
      .returning({ id: resourceTimeOff.id });
    return rows.length > 0;
  },
  async listServiceLinks(tenantId) {
    return db()
      .select({
        eventTypeId: eventTypeResources.eventTypeId,
        resourceId: eventTypeResources.resourceId,
      })
      .from(eventTypeResources)
      .where(eq(eventTypeResources.tenantId, tenantId));
  },
  async setServices(tenantId, resourceId, eventTypeIds) {
    await db().transaction(async (tx) => {
      const [owned] = await tx
        .select({ id: resources.id })
        .from(resources)
        .where(
          and(eq(resources.tenantId, tenantId), eq(resources.id, resourceId)),
        );
      if (!owned) return;
      await tx
        .delete(eventTypeResources)
        .where(
          and(
            eq(eventTypeResources.tenantId, tenantId),
            eq(eventTypeResources.resourceId, resourceId),
          ),
        );
      if (eventTypeIds.length === 0) return;
      const own = await tx
        .select({ id: eventTypes.id })
        .from(eventTypes)
        .where(
          and(
            eq(eventTypes.tenantId, tenantId),
            inArray(eventTypes.id, [...eventTypeIds]),
          ),
        );
      if (own.length === 0) return;
      await tx
        .insert(eventTypeResources)
        .values(own.map((e) => ({ tenantId, resourceId, eventTypeId: e.id })));
    });
  },
};

// ─── Bookings ───────────────────────────────────────────────────────────────

const toBooking = (row: typeof bookings.$inferSelect): Booking => ({
  id: row.id,
  tenantId: row.tenantId,
  eventTypeId: row.eventTypeId,
  resourceId: row.resourceId,
  resourceRequested: row.resourceRequested,
  contactId: row.contactId,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  status: row.status,
  source: row.source,
  attendee: {
    name: row.attendeeName,
    email: row.attendeeEmail,
    phone: row.attendeePhone,
  },
  notes: row.notes,
  internalNote: row.internalNote,
  attendeeTimeZone: row.attendeeTimeZone,
  manageToken: row.manageToken,
  cancelledAt: row.cancelledAt,
  cancelReason: row.cancelReason,
  createdAt: row.createdAt,
});

const toRow = (booking: Booking): typeof bookings.$inferInsert => ({
  id: booking.id,
  tenantId: booking.tenantId,
  eventTypeId: booking.eventTypeId,
  resourceId: booking.resourceId,
  resourceRequested: booking.resourceRequested,
  contactId: booking.contactId,
  startsAt: booking.startsAt,
  endsAt: booking.endsAt,
  status: booking.status,
  source: booking.source,
  attendeeName: booking.attendee.name,
  attendeeEmail: booking.attendee.email,
  attendeePhone: booking.attendee.phone,
  attendeeTimeZone: booking.attendeeTimeZone,
  notes: booking.notes,
  internalNote: booking.internalNote,
  manageToken: booking.manageToken,
  cancelledAt: booking.cancelledAt,
  cancelReason: booking.cancelReason,
  createdAt: booking.createdAt,
});

/** Postgres exclusion_violation: an exclusion constraint rejected the row. */
function isOverlap(error: unknown): boolean {
  for (let e: unknown = error; e; e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: string }).code === "23P01") return true;
  }
  return false;
}

const withTitle = { booking: bookings, eventTitle: eventTypes.title };
const toListItem = (row: {
  booking: typeof bookings.$inferSelect;
  eventTitle: string;
}): BookingListItem => ({
  ...toBooking(row.booking),
  eventTitle: row.eventTitle,
});

export const drizzleBookingRepository: BookingRepository = {
  async create(booking) {
    try {
      await db().insert(bookings).values(toRow(booking));
    } catch (error) {
      if (isOverlap(error)) throw new SlotUnavailableError();
      throw error;
    }
  },
  async update(booking) {
    try {
      const changed = await db()
        .update(bookings)
        .set({
          status: booking.status,
          startsAt: booking.startsAt,
          endsAt: booking.endsAt,
          resourceId: booking.resourceId,
          cancelledAt: booking.cancelledAt,
          cancelReason: booking.cancelReason,
          internalNote: booking.internalNote,
        })
        .where(
          and(
            eq(bookings.tenantId, booking.tenantId),
            eq(bookings.id, booking.id),
            // A cancellation is final: a change read before it must not
            // bring the booking back.
            booking.status === "cancelled"
              ? undefined
              : ne(bookings.status, "cancelled"),
          ),
        )
        .returning({ id: bookings.id });
      if (changed.length === 0 && booking.status !== "cancelled") {
        const [row] = await db()
          .select({ status: bookings.status })
          .from(bookings)
          .where(
            and(
              eq(bookings.tenantId, booking.tenantId),
              eq(bookings.id, booking.id),
            ),
          );
        if (row?.status === "cancelled")
          throw new BookingStateError("not_confirmed");
      }
    } catch (error) {
      if (isOverlap(error)) throw new SlotUnavailableError();
      throw error;
    }
  },
  async findById(id) {
    const [row] = await db()
      .select()
      .from(bookings)
      .where(eq(bookings.id, id))
      .limit(1);
    return row ? toBooking(row) : null;
  },
  async findInTenant(tenantId, id) {
    const [row] = await db()
      .select()
      .from(bookings)
      .where(and(eq(bookings.tenantId, tenantId), eq(bookings.id, id)))
      .limit(1);
    return row ? toBooking(row) : null;
  },
  async listBusy(tenantId, from, to) {
    return db()
      .select({
        bookingId: bookings.id,
        resourceId: bookings.resourceId,
        start: bookings.startsAt,
        end: bookings.endsAt,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.tenantId, tenantId),
          eq(bookings.status, "confirmed"),
          lt(bookings.startsAt, to),
          gt(bookings.endsAt, from),
        ),
      );
  },
  async list(tenantId, { scope, now, limit, resourceId }) {
    const condition =
      scope === "cancelled"
        ? eq(bookings.status, "cancelled")
        : scope === "upcoming"
          ? and(eq(bookings.status, "confirmed"), gt(bookings.endsAt, now))
          : // Past includes the ones the client missed.
            and(
              inArray(bookings.status, ["confirmed", "no_show"]),
              lt(bookings.endsAt, now),
            );
    const rows = await db()
      .select(withTitle)
      .from(bookings)
      .innerJoin(eventTypes, eq(eventTypes.id, bookings.eventTypeId))
      .where(
        and(
          eq(bookings.tenantId, tenantId),
          condition,
          resourceId ? eq(bookings.resourceId, resourceId) : undefined,
        ),
      )
      .orderBy(
        scope === "upcoming" ? asc(bookings.startsAt) : desc(bookings.startsAt),
      )
      .limit(limit);
    return rows.map(toListItem);
  },
  async listBetween(tenantId, from, to) {
    const rows = await db()
      .select(withTitle)
      .from(bookings)
      .innerJoin(eventTypes, eq(eventTypes.id, bookings.eventTypeId))
      .where(
        and(
          eq(bookings.tenantId, tenantId),
          inArray(bookings.status, ["confirmed", "no_show"]),
          gte(bookings.startsAt, from),
          lt(bookings.startsAt, to),
        ),
      )
      .orderBy(asc(bookings.startsAt));
    return rows.map(toListItem);
  },
  async listToRemind(tenantId, from, to) {
    const rows = await db()
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.tenantId, tenantId),
          eq(bookings.status, "confirmed"),
          isNotNull(bookings.attendeeEmail),
          gte(bookings.startsAt, from),
          lt(bookings.startsAt, to),
          sql`${bookings.reminderSentFor} is distinct from ${bookings.startsAt}`,
        ),
      )
      .orderBy(asc(bookings.startsAt));
    return rows.map(toBooking);
  },
  async markReminded(tenantId, id, startsAt) {
    await db()
      .update(bookings)
      .set({ reminderSentFor: startsAt })
      .where(and(eq(bookings.tenantId, tenantId), eq(bookings.id, id)));
  },
  async resourcesInUse(tenantId) {
    const rows = await db()
      .selectDistinct({ id: bookings.resourceId })
      .from(bookings)
      .where(eq(bookings.tenantId, tenantId));
    return rows.map((row) => row.id);
  },
  async countPendingByResource(tenantId, resourceId, now) {
    const [row] = await db()
      .select({ value: sql<number>`count(*)` })
      .from(bookings)
      .where(
        and(
          eq(bookings.tenantId, tenantId),
          eq(bookings.resourceId, resourceId),
          eq(bookings.status, "confirmed"),
          gt(bookings.endsAt, now),
        ),
      );
    return Number(row?.value ?? 0);
  },
  async countPending(tenantId, eventTypeId, now) {
    const [row] = await db()
      .select({ value: sql<number>`count(*)` })
      .from(bookings)
      .where(
        and(
          eq(bookings.tenantId, tenantId),
          eq(bookings.eventTypeId, eventTypeId),
          eq(bookings.status, "confirmed"),
          gt(bookings.endsAt, now),
        ),
      );
    return Number(row?.value ?? 0);
  },
  async listByContact(tenantId, contactId) {
    const rows = await db()
      .select(withTitle)
      .from(bookings)
      .innerJoin(eventTypes, eq(eventTypes.id, bookings.eventTypeId))
      .where(
        and(eq(bookings.tenantId, tenantId), eq(bookings.contactId, contactId)),
      )
      .orderBy(desc(bookings.startsAt));
    return rows.map(toListItem);
  },
};

// ─── Contacts ───────────────────────────────────────────────────────────────

const toContact = (row: typeof contacts.$inferSelect): Contact => ({
  id: row.id,
  tenantId: row.tenantId,
  email: row.email,
  name: row.name,
  phone: row.phone,
  notes: row.notes,
  tags: row.tags,
  marketingConsent: {
    given: row.marketingConsent,
    at: row.marketingConsentAt,
    source: row.marketingConsentSource,
  },
  restrictedAt: row.restrictedAt,
  createdAt: row.createdAt,
});

const toContactRow = (contact: Contact): typeof contacts.$inferInsert => ({
  id: contact.id,
  tenantId: contact.tenantId,
  email: contact.email,
  name: contact.name,
  phone: contact.phone,
  notes: contact.notes,
  tags: [...contact.tags],
  marketingConsent: contact.marketingConsent.given,
  marketingConsentAt: contact.marketingConsent.at,
  marketingConsentSource: contact.marketingConsent.source,
  restrictedAt: contact.restrictedAt,
  createdAt: contact.createdAt,
});

/** Postgres unique_violation on contacts_tenant_email_idx. */
function isEmailTaken(error: unknown): boolean {
  for (let e: unknown = error; e; e = (e as { cause?: unknown }).cause) {
    const pg = e as { code?: string; constraint?: string };
    if (pg.code === "23505" && pg.constraint === "contacts_tenant_email_idx")
      return true;
  }
  return false;
}

/** Search text is literal: % and _ typed by the user are not wildcards. */
const likePattern = (text: string) =>
  `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export const drizzleContactRepository: ContactRepository = {
  async upsertByEmail(contact) {
    const [row] = await db()
      .insert(contacts)
      .values(toContactRow(contact))
      .onConflictDoUpdate({
        target: [contacts.tenantId, contacts.email],
        // The email is not proof of who is booking: only fill a gap.
        set: { phone: sql`coalesce(${contacts.phone}, excluded.phone)` },
      })
      .returning();
    return toContact(row);
  },
  async create(contact) {
    try {
      await db().insert(contacts).values(toContactRow(contact));
    } catch (error) {
      if (isEmailTaken(error)) throw new ContactEmailTakenError();
      throw error;
    }
  },
  async update(tenantId, id, details, blocked) {
    const { name, email, phone } = details;
    try {
      await db().transaction(async (tx) => {
        const mine = and(eq(contacts.tenantId, tenantId), eq(contacts.id, id));
        const [before] = await tx.select().from(contacts).where(mine).limit(1);
        if (!before) return;
        await tx
          .update(contacts)
          .set({ name, email, phone, tags: [...details.tags] })
          .where(mine);
        // Bookings made for someone else with this email keep that name.
        const fixed = (
          column: AnyPgColumn,
          old: string | null,
          value: string | null,
        ) =>
          sql`case when ${column} is not distinct from ${old}::text then ${value}::text else ${column} end`;
        await tx
          .update(bookings)
          .set({
            attendeeName: fixed(bookings.attendeeName, before.name, name),
            attendeeEmail: fixed(bookings.attendeeEmail, before.email, email),
            attendeePhone: fixed(bookings.attendeePhone, before.phone, phone),
          })
          .where(
            and(eq(bookings.tenantId, tenantId), eq(bookings.contactId, id)),
          );
        if (blocked) await tx.insert(blockedRecords).values(blocked);
      });
    } catch (error) {
      if (isEmailTaken(error)) throw new ContactEmailTakenError();
      throw error;
    }
  },
  async list(tenantId, { search, tag, now, limit }) {
    const counted = and(
      eq(bookings.contactId, contacts.id),
      inArray(bookings.status, ["confirmed", "no_show"]),
    );
    const isConfirmed = sql`${bookings.status} = 'confirmed'`;
    const pattern = search ? likePattern(search) : undefined;
    const rows = await db()
      .select({
        contact: contacts,
        bookingsCount: sql<number>`count(*) filter (where ${isConfirmed})`,
        noShowCount: sql<number>`count(*) filter (where ${bookings.status} = 'no_show')`,
        // Last visit already started; next one still ahead. Missed ones don't count.
        lastBookingAt: max(
          sql<Date>`case when ${isConfirmed} and ${bookings.startsAt} <= ${now} then ${bookings.startsAt} end`,
        ),
        nextBookingAt: min(
          sql<Date>`case when ${isConfirmed} and ${bookings.startsAt} > ${now} then ${bookings.startsAt} end`,
        ),
      })
      .from(contacts)
      .leftJoin(bookings, counted)
      .where(
        and(
          eq(contacts.tenantId, tenantId),
          pattern
            ? or(
                ilike(contacts.name, pattern),
                ilike(contacts.email, pattern),
                ilike(contacts.phone, pattern),
              )
            : undefined,
          tag
            ? sql`exists (select 1 from unnest(${contacts.tags}) as t where lower(t) = lower(${tag}))`
            : undefined,
        ),
      )
      .groupBy(contacts.id)
      .orderBy(desc(max(bookings.startsAt)), asc(contacts.name))
      .limit(limit);
    return rows.map((row) => ({
      ...toContact(row.contact),
      bookingsCount: Number(row.bookingsCount),
      noShowCount: Number(row.noShowCount),
      lastBookingAt: row.lastBookingAt ? new Date(row.lastBookingAt) : null,
      nextBookingAt: row.nextBookingAt ? new Date(row.nextBookingAt) : null,
    }));
  },
  async findById(tenantId, id) {
    const [row] = await db()
      .select()
      .from(contacts)
      .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, id)))
      .limit(1);
    return row ? toContact(row) : null;
  },
  async findByEmail(tenantId, email) {
    const [row] = await db()
      .select()
      .from(contacts)
      .where(and(eq(contacts.tenantId, tenantId), eq(contacts.email, email)))
      .limit(1);
    return row ? toContact(row) : null;
  },
  async updateNotes(tenantId, id, notes, blocked) {
    await db().transaction(async (tx) => {
      const changed = await tx
        .update(contacts)
        .set({ notes })
        .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, id)))
        .returning({ id: contacts.id });
      if (blocked && changed.length > 0)
        await tx.insert(blockedRecords).values(blocked);
    });
  },
  async setRestricted(tenantId, id, at) {
    await db()
      .update(contacts)
      .set({ restrictedAt: at })
      .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, id)));
  },
  async listTags(tenantId) {
    // One row per tag ignoring case; shows the spelling used most recently.
    const result = await db().execute<{ tag: string; count: string }>(sql`
      select (array_agg(t order by ${contacts.createdAt} desc))[1] as tag,
             count(distinct ${contacts.id}) as count
      from ${contacts}, unnest(${contacts.tags}) as t
      where ${contacts.tenantId} = ${tenantId}
      group by lower(t)
      order by lower(t)
    `);
    return result.rows.map((row) => ({
      tag: row.tag,
      count: Number(row.count),
    }));
  },
  async setConsent(tenantId, id, consent) {
    await db()
      .update(contacts)
      .set({
        marketingConsent: consent.given,
        marketingConsentAt: consent.at,
        marketingConsentSource: consent.source,
      })
      .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, id)));
  },
  async merge(tenantId, merged, removeId, blocked) {
    await db().transaction(async (tx) => {
      const [removed] = await tx
        .select({ id: contacts.id })
        .from(contacts)
        .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, removeId)))
        .limit(1);
      if (!removed) return;
      await tx.insert(blockedRecords).values(blocked);
      await tx
        .update(consentEvents)
        .set({ contactId: merged.id })
        .where(
          and(
            eq(consentEvents.tenantId, tenantId),
            eq(consentEvents.contactId, removeId),
          ),
        );
      await tx
        .update(bookings)
        .set({ contactId: merged.id })
        .where(
          and(
            eq(bookings.tenantId, tenantId),
            eq(bookings.contactId, removeId),
          ),
        );
      await tx
        .update(contactActivity)
        .set({ contactId: merged.id })
        .where(
          and(
            eq(contactActivity.tenantId, tenantId),
            eq(contactActivity.contactId, removeId),
          ),
        );
      // Delete first: the merged card may take over the removed card's email.
      await tx
        .delete(contacts)
        .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, removeId)));
      const { id, tenantId: _t, ...values } = toContactRow(merged);
      await tx
        .update(contacts)
        .set(values)
        .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, id)));
    });
  },
  async erase(tenantId, id, blocked) {
    await db().transaction(async (tx) => {
      const [card] = await tx
        .select({ id: contacts.id })
        .from(contacts)
        .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, id)))
        .limit(1);
      if (!card) return;
      await tx.insert(blockedRecords).values(blocked);
      const mine = and(
        eq(bookings.tenantId, tenantId),
        eq(bookings.contactId, id),
      );
      await tx
        .update(bookings)
        .set({
          contactId: null,
          blockedRecordId: blocked.id,
          attendeeName: ERASED_NAME,
          attendeeEmail: null,
          attendeePhone: null,
          notes: null,
          internalNote: null,
          // The client may have written personal details here too.
          cancelReason: null,
          // What could tie the booking back to a person: the link in their
          // inbox, their time zone and the exact moment they booked.
          manageToken: sql`gen_random_uuid()::text`,
          attendeeTimeZone: "UTC",
          createdAt: sql`date_trunc('day', ${bookings.startsAt}, 'UTC')`,
          cancelledAt: sql`case when ${bookings.cancelledAt} is null then null else date_trunc('day', ${bookings.startsAt}, 'UTC') end`,
        })
        .where(mine);
      // The activity rows go with the card (on delete cascade).
      await tx
        .delete(contacts)
        .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, id)));
    });
  },
  async listInactive(tenantId, before, limit) {
    const rows = await db()
      .select()
      .from(contacts)
      .where(
        and(
          eq(contacts.tenantId, tenantId),
          lt(contacts.createdAt, before),
          isNull(contacts.restrictedAt),
          notExists(
            db()
              .select({ id: bookings.id })
              .from(bookings)
              .where(
                and(
                  eq(bookings.contactId, contacts.id),
                  gte(bookings.startsAt, before),
                ),
              ),
          ),
        ),
      )
      .limit(limit);
    return rows.map(toContact);
  },
};

// ─── Consent and blocked data ───────────────────────────────────────────────

export const drizzleConsentRepository: ConsentRepository = {
  async record(event) {
    await db().insert(consentEvents).values(event);
  },
  async listByContact(tenantId, contactId) {
    return db()
      .select()
      .from(consentEvents)
      .where(
        and(
          eq(consentEvents.tenantId, tenantId),
          eq(consentEvents.contactId, contactId),
        ),
      )
      .orderBy(desc(consentEvents.createdAt));
  },
  async findByToken(token) {
    const [row] = await db()
      .select()
      .from(consentEvents)
      .where(eq(consentEvents.token, token))
      .limit(1);
    return row ?? null;
  },
};

export const drizzleBlockedDataRepository: BlockedDataRepository = {
  async add(record) {
    await db().insert(blockedRecords).values(record);
  },
  count: (tenantId) =>
    db().$count(blockedRecords, eq(blockedRecords.tenantId, tenantId)),
  async destroyExpired(now) {
    const rows = await db()
      .delete(blockedRecords)
      .where(
        and(
          lte(blockedRecords.destroyAt, now),
          isNull(blockedRecords.holdReason),
        ),
      )
      .returning({ id: blockedRecords.id });
    return rows.length;
  },
};

// ─── Activity ───────────────────────────────────────────────────────────────

export const drizzleActivityRepository: ActivityRepository = {
  async record(entry) {
    await db()
      .insert(contactActivity)
      .values({
        id: entry.id,
        tenantId: entry.tenantId,
        contactId: entry.contactId,
        actorUserId: entry.actor?.userId || null,
        actorName: entry.actor?.name ?? null,
        action: entry.action,
        detail: entry.detail,
        createdAt: entry.createdAt,
      });
  },
  async listByContact(tenantId, contactId, limit) {
    const rows = await db()
      .select()
      .from(contactActivity)
      .where(
        and(
          eq(contactActivity.tenantId, tenantId),
          eq(contactActivity.contactId, contactId),
        ),
      )
      .orderBy(desc(contactActivity.createdAt))
      .limit(limit);
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      contactId: row.contactId,
      actor:
        row.actorName !== null
          ? { userId: row.actorUserId ?? "", name: row.actorName }
          : null,
      action: row.action as ActivityEntry["action"],
      detail: row.detail,
      createdAt: row.createdAt,
    }));
  },
};

export const drizzleBusinessActivityRepository: BusinessActivityRepository = {
  async record(entry) {
    await db()
      .insert(businessActivity)
      .values({
        id: entry.id,
        tenantId: entry.tenantId,
        actorUserId: entry.actor?.userId || null,
        actorName: entry.actor?.name ?? null,
        action: entry.action,
        detail: entry.detail,
        createdAt: entry.createdAt,
      });
  },
  async listByTenant(tenantId, limit) {
    const rows = await db()
      .select()
      .from(businessActivity)
      .where(eq(businessActivity.tenantId, tenantId))
      .orderBy(desc(businessActivity.createdAt))
      .limit(limit);
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      actor:
        row.actorName === null
          ? null
          : { userId: row.actorUserId ?? "", name: row.actorName },
      action: row.action as BusinessAction,
      detail: row.detail,
      createdAt: row.createdAt,
    }));
  },
  async deleteBefore(before) {
    const rows = await db()
      .delete(businessActivity)
      .where(lt(businessActivity.createdAt, before))
      .returning({ id: businessActivity.id });
    return rows.length;
  },
};
