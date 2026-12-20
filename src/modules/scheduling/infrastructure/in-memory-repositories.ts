import type {
  ActivityRepository,
  BookingListItem,
  BookingRepository,
  ContactRepository,
  EventTypeRepository,
  ScheduleRepository,
} from "../application/ports";
import type { ActivityEntry } from "../domain/activity";
import type { WeeklySchedule } from "../domain/availability";
import { type Booking, SlotUnavailableError } from "../domain/booking";
import {
  type Contact,
  ContactEmailTakenError,
  ERASED_NAME,
} from "../domain/contact";
import type { EventType } from "../domain/event-type";

/** In-memory adapters for unit tests. They share state like one database. */
export function createInMemoryRepositories() {
  const eventTypeRows = new Map<string, EventType>();
  const scheduleRows = new Map<string, WeeklySchedule>();
  const bookingRows = new Map<string, Booking>();
  const contactRows = new Map<string, Contact>();
  const activityRows: ActivityEntry[] = [];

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

  const schedules: ScheduleRepository = {
    find: async (tenantId) => scheduleRows.get(tenantId) ?? null,
    save: async (tenantId, schedule) => {
      scheduleRows.set(tenantId, schedule);
    },
  };

  /** Same rule as the bookings_no_overlap constraint. */
  const overlaps = (booking: Booking) =>
    booking.status === "confirmed" &&
    [...bookingRows.values()].some(
      (b) =>
        b.id !== booking.id &&
        b.tenantId === booking.tenantId &&
        b.status === "confirmed" &&
        b.startsAt < booking.endsAt &&
        b.endsAt > booking.startsAt,
    );

  const bookings: BookingRepository = {
    create: async (booking) => {
      if (overlaps(booking)) throw new SlotUnavailableError();
      bookingRows.set(booking.id, booking);
    },
    update: async (booking) => {
      const current = bookingRows.get(booking.id);
      if (current?.tenantId !== booking.tenantId) return;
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
        .map((b) => ({ bookingId: b.id, start: b.startsAt, end: b.endsAt })),
    list: async (tenantId, { scope, now, limit }) =>
      [...bookingRows.values()]
        .filter((b) => {
          if (b.tenantId !== tenantId) return false;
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
            name: contact.name,
            phone: contact.phone ?? existing.phone,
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
    update: async (tenantId, id, details) => {
      const found = contactRows.get(id);
      if (found?.tenantId !== tenantId) return;
      if (sameEmail(tenantId, details.email, id))
        throw new ContactEmailTakenError();
      contactRows.set(id, { ...found, ...details });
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
    updateNotes: async (tenantId, id, notes) => {
      const found = contactRows.get(id);
      if (found?.tenantId === tenantId)
        contactRows.set(id, { ...found, notes });
    },
    setConsent: async (tenantId, id, consent) => {
      const found = contactRows.get(id);
      if (found?.tenantId === tenantId)
        contactRows.set(id, { ...found, marketingConsent: consent });
    },
    merge: async (tenantId, merged, removeId) => {
      const removed = contactRows.get(removeId);
      if (removed?.tenantId !== tenantId) return;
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
    erase: async (tenantId, id) => {
      if (contactRows.get(id)?.tenantId !== tenantId) return;
      for (const b of bookingRows.values())
        if (b.tenantId === tenantId && b.contactId === id)
          bookingRows.set(b.id, {
            ...b,
            contactId: null,
            attendee: { name: ERASED_NAME, email: null, phone: null },
            notes: null,
            internalNote: null,
            cancelReason: null,
          });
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

  return { eventTypes, schedules, bookings, contacts, activity };
}
