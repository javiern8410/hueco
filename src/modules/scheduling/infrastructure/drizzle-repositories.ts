import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  lt,
  max,
  min,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import {
  bookings,
  contactActivity,
  contacts,
  eventTypes,
  schedules,
} from "@/db/schema";
import type {
  ActivityRepository,
  BookingListItem,
  BookingRepository,
  ContactRepository,
  EventTypeRepository,
  ScheduleRepository,
} from "../application/ports";
import type { ActivityEntry } from "../domain/activity";
import { type Booking, SlotUnavailableError } from "../domain/booking";
import {
  type Contact,
  ContactEmailTakenError,
  ERASED_NAME,
} from "../domain/contact";
import type { EventType } from "../domain/event-type";

// ─── Event types ────────────────────────────────────────────────────────────

const toEventType = (row: typeof eventTypes.$inferSelect): EventType => ({
  id: row.id,
  tenantId: row.tenantId,
  title: row.title,
  slug: row.slug,
  description: row.description,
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
};

// ─── Bookings ───────────────────────────────────────────────────────────────

const toBooking = (row: typeof bookings.$inferSelect): Booking => ({
  id: row.id,
  tenantId: row.tenantId,
  eventTypeId: row.eventTypeId,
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

/** Postgres exclusion_violation: bookings_no_overlap rejected the row. */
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
      await db()
        .update(bookings)
        .set({
          status: booking.status,
          startsAt: booking.startsAt,
          endsAt: booking.endsAt,
          cancelledAt: booking.cancelledAt,
          cancelReason: booking.cancelReason,
          internalNote: booking.internalNote,
        })
        .where(
          and(
            eq(bookings.tenantId, booking.tenantId),
            eq(bookings.id, booking.id),
          ),
        );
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
  async list(tenantId, { scope, now, limit }) {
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
      .where(and(eq(bookings.tenantId, tenantId), condition))
      .orderBy(
        scope === "upcoming" ? asc(bookings.startsAt) : desc(bookings.startsAt),
      )
      .limit(limit);
    return rows.map(toListItem);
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
        // Latest booking wins for name; keep a known phone if the new one is empty.
        set: {
          name: contact.name,
          phone: sql`coalesce(excluded.phone, ${contacts.phone})`,
        },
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
  async update(tenantId, id, details) {
    try {
      await db()
        .update(contacts)
        .set({
          name: details.name,
          email: details.email,
          phone: details.phone,
          tags: [...details.tags],
        })
        .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, id)));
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
  async updateNotes(tenantId, id, notes) {
    await db()
      .update(contacts)
      .set({ notes })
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
  async merge(tenantId, merged, removeId) {
    await db().transaction(async (tx) => {
      const [removed] = await tx
        .select({ id: contacts.id })
        .from(contacts)
        .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, removeId)))
        .limit(1);
      if (!removed) return;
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
  async erase(tenantId, id) {
    await db().transaction(async (tx) => {
      const mine = and(
        eq(bookings.tenantId, tenantId),
        eq(bookings.contactId, id),
      );
      await tx
        .update(bookings)
        .set({
          contactId: null,
          attendeeName: ERASED_NAME,
          attendeeEmail: null,
          attendeePhone: null,
          notes: null,
          internalNote: null,
          // The client may have written personal details here too.
          cancelReason: null,
        })
        .where(mine);
      // The activity rows go with the card (on delete cascade).
      await tx
        .delete(contacts)
        .where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, id)));
    });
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
