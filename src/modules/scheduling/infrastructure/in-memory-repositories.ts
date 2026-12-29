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
import type { WeeklySchedule } from "../domain/availability";
import type { BlockedRecord } from "../domain/blocking";
import {
  type Booking,
  BookingStateError,
  SlotUnavailableError,
} from "../domain/booking";
import type { BusinessActivityEntry } from "../domain/business-activity";
import type { ConsentEvent } from "../domain/consent";
import {
  type Contact,
  ContactEmailTakenError,
  ERASED_NAME,
} from "../domain/contact";
import {
  type DateException,
  DateExceptionOverlapError,
  overlaps as sharesDay,
} from "../domain/date-exceptions";
import type { EventType } from "../domain/event-type";
import type { Resource, ResourceTimeOff } from "../domain/resource";

const startOfUtcDay = (date: Date) =>
  new Date(`${date.toISOString().slice(0, 10)}T00:00:00Z`);

/** In-memory adapters for unit tests. They share state like one database. */
export function createInMemoryRepositories() {
  const eventTypeRows = new Map<string, EventType>();
  const scheduleRows = new Map<string, WeeklySchedule>();
  const bookingRows = new Map<string, Booking>();
  const contactRows = new Map<string, Contact>();
  const activityRows: ActivityEntry[] = [];
  const consentRows: ConsentEvent[] = [];
  const blockedRows: BlockedRecord[] = [];
  /** Booking id → the sealed copy of its erased client. */
  const erasedBookings = new Map<string, string>();

  const withTitle = (booking: Booking): BookingListItem => ({
    ...booking,
    eventTitle: eventTypeRows.get(booking.eventTypeId)?.title ?? "",
  });

  const eventTypes: EventTypeRepository = {
    listByTenant: async (tenantId) =>
      [...eventTypeRows.values()]
        .filter((e) => e.tenantId === tenantId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
    findById: async (tenantId, id) => {
      const found = eventTypeRows.get(id);
      return found?.tenantId === tenantId ? found : null;
    },
    findBySlug: async (tenantId, slug) =>
      [...eventTypeRows.values()].find(
        (e) => e.tenantId === tenantId && e.slug === slug,
      ) ?? null,
    save: async (eventType) => {
      const current = eventTypeRows.get(eventType.id);
      if (current && current.tenantId !== eventType.tenantId) return;
      // Like event_types_tenant_slug_idx: one address per business.
      const clash = [...eventTypeRows.values()].some(
        (e) =>
          e.tenantId === eventType.tenantId &&
          e.slug === eventType.slug &&
          e.id !== eventType.id,
      );
      if (clash) throw new Error("duplicate slug");
      eventTypeRows.set(eventType.id, eventType);
    },
    slugTaken: async (tenantId, slug, exceptId) =>
      [...eventTypeRows.values()].some(
        (e) => e.tenantId === tenantId && e.slug === slug && e.id !== exceptId,
      ),
    delete: async (tenantId, id) => {
      const found = eventTypeRows.get(id);
      if (found?.tenantId !== tenantId) return;
      const inUse = [...bookingRows.values()].some((b) => b.eventTypeId === id);
      if (inUse) eventTypeRows.set(id, { ...found, active: false });
      else eventTypeRows.delete(id);
    },
  };

  const exceptionRows: DateException[] = [];
  const schedules: ScheduleRepository = {
    find: async (tenantId) => scheduleRows.get(tenantId) ?? null,
    save: async (tenantId, schedule) => {
      scheduleRows.set(tenantId, schedule);
    },
    listExceptions: async (tenantId, from) =>
      exceptionRows
        .filter((e) => e.tenantId === tenantId && e.endsOn >= from)
        .sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1)),
    addException: async (exception) => {
      // Same rule as the schedule_exceptions_no_overlap constraint.
      if (
        exceptionRows.some(
          (e) => e.tenantId === exception.tenantId && sharesDay(e, exception),
        )
      )
        throw new DateExceptionOverlapError();
      exceptionRows.push(exception);
    },
    deleteException: async (tenantId, id) => {
      const index = exceptionRows.findIndex(
        (e) => e.tenantId === tenantId && e.id === id,
      );
      if (index < 0) return false;
      exceptionRows.splice(index, 1);
      return true;
    },
  };

  const resourceRows = new Map<string, Resource>();
  const resourceScheduleRows = new Map<
    string,
    { tenantId: string; days: WeeklySchedule["days"] }
  >();
  const timeOffRows: ResourceTimeOff[] = [];
  const serviceLinkRows: {
    tenantId: string;
    eventTypeId: string;
    resourceId: string;
  }[] = [];
  const ownResource = (tenantId: string, id: string) =>
    resourceRows.get(id)?.tenantId === tenantId;

  const resources: ResourceRepository = {
    list: async (tenantId) =>
      [...resourceRows.values()]
        .filter((r) => r.tenantId === tenantId)
        .sort(
          (a, b) =>
            a.position - b.position ||
            a.createdAt.getTime() - b.createdAt.getTime(),
        ),
    create: async (resource) => {
      if (!resourceRows.has(resource.id))
        resourceRows.set(resource.id, resource);
    },
    update: async (resource) => {
      if (ownResource(resource.tenantId, resource.id))
        resourceRows.set(resource.id, resource);
    },
    delete: async (tenantId, id) => {
      if (!ownResource(tenantId, id)) return false;
      if ([...bookingRows.values()].some((b) => b.resourceId === id))
        return false;
      resourceRows.delete(id);
      resourceScheduleRows.delete(id);
      for (let i = timeOffRows.length - 1; i >= 0; i--)
        if (timeOffRows[i].resourceId === id) timeOffRows.splice(i, 1);
      for (let i = serviceLinkRows.length - 1; i >= 0; i--)
        if (serviceLinkRows[i].resourceId === id) serviceLinkRows.splice(i, 1);
      return true;
    },
    listSchedules: async (tenantId) =>
      [...resourceScheduleRows.entries()]
        .filter(([, row]) => row.tenantId === tenantId)
        .map(([resourceId, row]) => ({ resourceId, days: row.days })),
    saveSchedule: async (tenantId, resourceId, days) => {
      if (!ownResource(tenantId, resourceId)) return;
      if (days) resourceScheduleRows.set(resourceId, { tenantId, days });
      else resourceScheduleRows.delete(resourceId);
    },
    listTimeOff: async (tenantId, from) =>
      timeOffRows
        .filter((t) => t.tenantId === tenantId && t.endsOn >= from)
        .sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1)),
    addTimeOff: async (timeOff) => {
      // Same rule as the tenant-checked foreign key.
      if (!ownResource(timeOff.tenantId, timeOff.resourceId))
        throw new Error("Unknown resource");
      timeOffRows.push(timeOff);
    },
    deleteTimeOff: async (tenantId, id) => {
      const index = timeOffRows.findIndex(
        (t) => t.tenantId === tenantId && t.id === id,
      );
      if (index < 0) return false;
      timeOffRows.splice(index, 1);
      return true;
    },
    listServiceLinks: async (tenantId) =>
      serviceLinkRows
        .filter((l) => l.tenantId === tenantId)
        .map(({ eventTypeId, resourceId }) => ({ eventTypeId, resourceId })),
    setServices: async (tenantId, resourceId, eventTypeIds) => {
      if (!ownResource(tenantId, resourceId)) return;
      const kept = serviceLinkRows.filter((l) => l.resourceId !== resourceId);
      serviceLinkRows.splice(0, serviceLinkRows.length, ...kept);
      for (const eventTypeId of new Set(eventTypeIds))
        if (eventTypeRows.get(eventTypeId)?.tenantId === tenantId)
          serviceLinkRows.push({ tenantId, eventTypeId, resourceId });
    },
  };

  /** Same rule as the tenant-checked foreign key on bookings.resource_id. */
  const checkResource = (booking: Booking) => {
    if (!ownResource(booking.tenantId, booking.resourceId))
      throw new Error("Unknown resource");
  };

  /** Same rule as the bookings_no_overlap_per_resource constraint. */
  const overlaps = (booking: Booking) =>
    booking.status === "confirmed" &&
    [...bookingRows.values()].some(
      (b) =>
        b.id !== booking.id &&
        b.resourceId === booking.resourceId &&
        b.status === "confirmed" &&
        b.startsAt < booking.endsAt &&
        b.endsAt > booking.startsAt,
    );

  /** Booking id → the start time it was reminded for. */
  const reminded = new Map<string, number>();
  const bookings: BookingRepository = {
    create: async (booking) => {
      checkResource(booking);
      if (overlaps(booking)) throw new SlotUnavailableError();
      bookingRows.set(booking.id, booking);
    },
    update: async (booking) => {
      const current = bookingRows.get(booking.id);
      if (current?.tenantId !== booking.tenantId) return;
      if (current.status === "cancelled" && booking.status !== "cancelled")
        throw new BookingStateError("not_confirmed");
      checkResource(booking);
      if (overlaps(booking)) throw new SlotUnavailableError();
      bookingRows.set(booking.id, booking);
    },
    findById: async (id) => bookingRows.get(id) ?? null,
    findInTenant: async (tenantId, id) => {
      const found = bookingRows.get(id);
      return found?.tenantId === tenantId ? found : null;
    },
    listBusy: async (tenantId, from, to) =>
      [...bookingRows.values()]
        .filter(
          (b) =>
            b.tenantId === tenantId &&
            b.status === "confirmed" &&
            b.startsAt < to &&
            b.endsAt > from,
        )
        .map((b) => ({
          bookingId: b.id,
          resourceId: b.resourceId,
          start: b.startsAt,
          end: b.endsAt,
        })),
    list: async (tenantId, { scope, now, limit, resourceId }) =>
      [...bookingRows.values()]
        .filter((b) => {
          if (b.tenantId !== tenantId) return false;
          if (resourceId && b.resourceId !== resourceId) return false;
          if (scope === "cancelled") return b.status === "cancelled";
          if (scope === "upcoming")
            return b.status === "confirmed" && b.endsAt > now;
          return b.status !== "cancelled" && b.endsAt < now;
        })
        .sort((a, b) =>
          scope === "upcoming"
            ? a.startsAt.getTime() - b.startsAt.getTime()
            : b.startsAt.getTime() - a.startsAt.getTime(),
        )
        .slice(0, limit)
        .map(withTitle),
    listBetween: async (tenantId, from, to) =>
      [...bookingRows.values()]
        .filter(
          (b) =>
            b.tenantId === tenantId &&
            b.status !== "cancelled" &&
            b.startsAt >= from &&
            b.startsAt < to,
        )
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
        .map(withTitle),
    listToRemind: async (tenantId, from, to) =>
      [...bookingRows.values()].filter(
        (b) =>
          b.tenantId === tenantId &&
          b.status === "confirmed" &&
          b.attendee.email !== null &&
          b.startsAt >= from &&
          b.startsAt < to &&
          reminded.get(b.id) !== b.startsAt.getTime(),
      ),
    markReminded: async (tenantId, id, startsAt) => {
      if (bookingRows.get(id)?.tenantId === tenantId)
        reminded.set(id, startsAt.getTime());
    },
    resourcesInUse: async (tenantId) => [
      ...new Set(
        [...bookingRows.values()]
          .filter((b) => b.tenantId === tenantId)
          .map((b) => b.resourceId),
      ),
    ],
    countPendingByResource: async (tenantId, resourceId, now) =>
      [...bookingRows.values()].filter(
        (b) =>
          b.tenantId === tenantId &&
          b.resourceId === resourceId &&
          b.status === "confirmed" &&
          b.endsAt > now,
      ).length,
    countPending: async (tenantId, eventTypeId, now) =>
      [...bookingRows.values()].filter(
        (b) =>
          b.tenantId === tenantId &&
          b.eventTypeId === eventTypeId &&
          b.status === "confirmed" &&
          b.endsAt > now,
      ).length,
    listByContact: async (tenantId, contactId) =>
      [...bookingRows.values()]
        .filter((b) => b.tenantId === tenantId && b.contactId === contactId)
        .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())
        .map(withTitle),
  };

  const sameEmail = (tenantId: string, email: string | null, id?: string) =>
    email !== null &&
    [...contactRows.values()].some(
      (c) => c.tenantId === tenantId && c.email === email && c.id !== id,
    );
  const lower = (text: string) => text.toLocaleLowerCase("es");

  const contacts: ContactRepository = {
    upsertByEmail: async (contact) => {
      const existing = [...contactRows.values()].find(
        (c) => c.tenantId === contact.tenantId && c.email === contact.email,
      );
      const saved = existing
        ? {
            ...existing,
            phone: existing.phone ?? contact.phone,
          }
        : contact;
      contactRows.set(saved.id, saved);
      return saved;
    },
    create: async (contact) => {
      if (sameEmail(contact.tenantId, contact.email))
        throw new ContactEmailTakenError();
      contactRows.set(contact.id, contact);
    },
    update: async (tenantId, id, details, blocked) => {
      const found = contactRows.get(id);
      if (found?.tenantId !== tenantId) return;
      if (sameEmail(tenantId, details.email, id))
        throw new ContactEmailTakenError();
      contactRows.set(id, { ...found, ...details });
      for (const b of bookingRows.values())
        if (b.tenantId === tenantId && b.contactId === id) {
          const { name, email, phone } = b.attendee;
          bookingRows.set(b.id, {
            ...b,
            attendee: {
              name: name === found.name ? details.name : name,
              email: email === found.email ? details.email : email,
              phone: phone === found.phone ? details.phone : phone,
            },
          });
        }
      if (blocked) blockedRows.push(blocked);
    },
    list: async (tenantId, { search, tag, now, limit }) =>
      [...contactRows.values()]
        .filter((c) => {
          if (c.tenantId !== tenantId) return false;
          if (tag && !c.tags.some((t) => lower(t) === lower(tag))) return false;
          if (!search) return true;
          const needle = lower(search);
          return [c.name, c.email, c.phone].some(
            (field) => field !== null && lower(field).includes(needle),
          );
        })
        .map((c) => {
          const mine = [...bookingRows.values()].filter(
            (b) => b.contactId === c.id,
          );
          const own = mine.filter((b) => b.status === "confirmed");
          const starts = own.map((b) => b.startsAt.getTime());
          const future = starts.filter((t) => t > now.getTime());
          const past = starts.filter((t) => t <= now.getTime());
          const summary = {
            ...c,
            bookingsCount: own.length,
            noShowCount: mine.filter((b) => b.status === "no_show").length,
            lastBookingAt: past.length ? new Date(Math.max(...past)) : null,
            nextBookingAt: future.length ? new Date(Math.min(...future)) : null,
          };
          // Sorted like the SQL adapter: latest booking (past or future) first.
          const counted = mine
            .filter((b) => b.status !== "cancelled")
            .map((b) => b.startsAt.getTime());
          return {
            summary,
            latest: counted.length ? Math.max(...counted) : -1,
          };
        })
        .sort(
          (a, b) =>
            b.latest - a.latest || a.summary.name.localeCompare(b.summary.name),
        )
        .map(({ summary }) => summary)
        .slice(0, limit),
    findById: async (tenantId, id) => {
      const found = contactRows.get(id);
      return found?.tenantId === tenantId ? found : null;
    },
    findByEmail: async (tenantId, email) =>
      [...contactRows.values()].find(
        (c) => c.tenantId === tenantId && c.email === email,
      ) ?? null,
    updateNotes: async (tenantId, id, notes, blocked) => {
      const found = contactRows.get(id);
      if (found?.tenantId !== tenantId) return;
      contactRows.set(id, { ...found, notes });
      if (blocked) blockedRows.push(blocked);
    },
    setRestricted: async (tenantId, id, at) => {
      const found = contactRows.get(id);
      if (found?.tenantId === tenantId)
        contactRows.set(id, { ...found, restrictedAt: at });
    },
    setConsent: async (tenantId, id, consent) => {
      const found = contactRows.get(id);
      if (found?.tenantId === tenantId)
        contactRows.set(id, { ...found, marketingConsent: consent });
    },
    merge: async (tenantId, merged, removeId, blocked) => {
      const removed = contactRows.get(removeId);
      if (removed?.tenantId !== tenantId) return;
      blockedRows.push(blocked);
      consentRows.forEach((event, i) => {
        if (event.contactId === removeId)
          consentRows[i] = { ...event, contactId: merged.id };
      });
      for (const b of bookingRows.values())
        if (b.tenantId === tenantId && b.contactId === removeId)
          bookingRows.set(b.id, { ...b, contactId: merged.id });
      activityRows.forEach((entry, i) => {
        if (entry.tenantId === tenantId && entry.contactId === removeId)
          activityRows[i] = { ...entry, contactId: merged.id };
      });
      contactRows.delete(removeId);
      contactRows.set(merged.id, merged);
    },
    listInactive: async (tenantId, before, limit) =>
      [...contactRows.values()]
        .filter(
          (c) =>
            c.tenantId === tenantId &&
            c.createdAt < before &&
            !c.restrictedAt &&
            ![...bookingRows.values()].some(
              (b) => b.contactId === c.id && b.startsAt >= before,
            ),
        )
        .slice(0, limit),
    erase: async (tenantId, id, blocked) => {
      if (contactRows.get(id)?.tenantId !== tenantId) return;
      blockedRows.push(blocked);
      for (let i = consentRows.length - 1; i >= 0; i--)
        if (consentRows[i].contactId === id) consentRows.splice(i, 1);
      for (const b of bookingRows.values())
        if (b.tenantId === tenantId && b.contactId === id) {
          erasedBookings.set(b.id, blocked.id);
          bookingRows.set(b.id, {
            ...b,
            contactId: null,
            attendee: { name: ERASED_NAME, email: null, phone: null },
            notes: null,
            internalNote: null,
            cancelReason: null,
            manageToken: crypto.randomUUID(),
            attendeeTimeZone: "UTC",
            createdAt: startOfUtcDay(b.startsAt),
            cancelledAt: b.cancelledAt && startOfUtcDay(b.startsAt),
          });
        }
      for (let i = activityRows.length - 1; i >= 0; i--)
        if (activityRows[i].contactId === id) activityRows.splice(i, 1);
      contactRows.delete(id);
    },
    listTags: async (tenantId) => {
      const tags = new Map<
        string,
        { tag: string; ids: Set<string>; at: number }
      >();
      for (const c of contactRows.values()) {
        if (c.tenantId !== tenantId) continue;
        for (const tag of c.tags) {
          const entry = tags.get(lower(tag)) ?? { tag, ids: new Set(), at: -1 };
          if (c.createdAt.getTime() > entry.at) {
            entry.tag = tag;
            entry.at = c.createdAt.getTime();
          }
          entry.ids.add(c.id);
          tags.set(lower(tag), entry);
        }
      }
      return [...tags.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([, entry]) => ({ tag: entry.tag, count: entry.ids.size }));
    },
  };

  const activity: ActivityRepository = {
    record: async (entry) => {
      activityRows.push(entry);
    },
    listByContact: async (tenantId, contactId, limit) =>
      activityRows
        .filter((e) => e.tenantId === tenantId && e.contactId === contactId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit),
  };

  const businessActivityRows: BusinessActivityEntry[] = [];
  const businessActivity: BusinessActivityRepository = {
    record: async (entry) => {
      businessActivityRows.push(entry);
    },
    listByTenant: async (tenantId, limit) =>
      businessActivityRows
        .filter((e) => e.tenantId === tenantId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit),
    deleteBefore: async (before) => {
      const kept = businessActivityRows.filter((e) => e.createdAt >= before);
      const removed = businessActivityRows.length - kept.length;
      businessActivityRows.splice(0, businessActivityRows.length, ...kept);
      return removed;
    },
  };

  const consents: ConsentRepository = {
    record: async (event) => {
      consentRows.push(event);
    },
    listByContact: async (tenantId, contactId) =>
      consentRows
        .filter((e) => e.tenantId === tenantId && e.contactId === contactId)
        .reverse()
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    findByToken: async (token) =>
      consentRows.find((e) => e.token === token) ?? null,
  };

  const blocked: BlockedDataRepository = {
    add: async (record) => {
      blockedRows.push(record);
    },
    count: async (tenantId) =>
      blockedRows.filter((r) => r.tenantId === tenantId).length,
    destroyExpired: async (now) => {
      const before = blockedRows.length;
      const kept = blockedRows.filter((r) => r.destroyAt > now);
      blockedRows.splice(0, before, ...kept);
      for (const [bookingId, recordId] of erasedBookings)
        if (!kept.some((r) => r.id === recordId)) bookingRows.delete(bookingId);
      return before - kept.length;
    },
  };

  return {
    eventTypes,
    schedules,
    resources,
    bookings,
    contacts,
    activity,
    businessActivity,
    consents,
    blocked,
    /** For unit tests: what was sealed. */
    blockedRows,
  };
}
