import type {
  BookingListItem,
  BookingRepository,
  ContactRepository,
  EventTypeRepository,
  ScheduleRepository,
} from "../application/ports";
import type { WeeklySchedule } from "../domain/availability";
import { type Booking, SlotUnavailableError } from "../domain/booking";
import type { Contact } from "../domain/contact";
import type { EventType } from "../domain/event-type";

/** In-memory adapters for unit tests. They share state like one database. */
export function createInMemoryRepositories() {
  const eventTypeRows = new Map<string, EventType>();
  const scheduleRows = new Map<string, WeeklySchedule>();
  const bookingRows = new Map<string, Booking>();
  const contactRows = new Map<string, Contact>();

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

  const bookings: BookingRepository = {
    create: async (booking) => {
      const overlaps = [...bookingRows.values()].some(
        (b) =>
          b.tenantId === booking.tenantId &&
          b.status === "confirmed" &&
          booking.status === "confirmed" &&
          b.startsAt < booking.endsAt &&
          b.endsAt > booking.startsAt,
      );
      if (overlaps) throw new SlotUnavailableError();
      bookingRows.set(booking.id, booking);
    },
    update: async (booking) => {
      const current = bookingRows.get(booking.id);
      if (current?.tenantId === booking.tenantId)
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
        .map((b) => ({ start: b.startsAt, end: b.endsAt })),
    list: async (tenantId, { scope, now, limit }) =>
      [...bookingRows.values()]
        .filter((b) => {
          if (b.tenantId !== tenantId) return false;
          if (scope === "cancelled") return b.status === "cancelled";
          if (b.status !== "confirmed") return false;
          return scope === "upcoming" ? b.endsAt > now : b.endsAt < now;
        })
        .sort((a, b) =>
          scope === "upcoming"
            ? a.startsAt.getTime() - b.startsAt.getTime()
            : b.startsAt.getTime() - a.startsAt.getTime(),
        )
        .slice(0, limit)
        .map(withTitle),
    listByContact: async (tenantId, contactId) =>
      [...bookingRows.values()]
        .filter((b) => b.tenantId === tenantId && b.contactId === contactId)
        .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())
        .map(withTitle),
  };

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
    list: async (tenantId, { search, now, limit }) =>
      [...contactRows.values()]
        .filter(
          (c) =>
            c.tenantId === tenantId &&
            (!search ||
              c.name.toLowerCase().includes(search.toLowerCase()) ||
              c.email.includes(search.toLowerCase())),
        )
        .map((c) => {
          const own = [...bookingRows.values()].filter(
            (b) => b.contactId === c.id && b.status === "confirmed",
          );
          const starts = own.map((b) => b.startsAt.getTime());
          const future = starts.filter((t) => t > now.getTime());
          return {
            ...c,
            bookingsCount: own.length,
            lastBookingAt: starts.length ? new Date(Math.max(...starts)) : null,
            nextBookingAt: future.length ? new Date(Math.min(...future)) : null,
          };
        })
        .sort(
          (a, b) =>
            (b.lastBookingAt?.getTime() ?? -1) -
              (a.lastBookingAt?.getTime() ?? -1) ||
            a.name.localeCompare(b.name),
        )
        .slice(0, limit),
    findById: async (tenantId, id) => {
      const found = contactRows.get(id);
      return found?.tenantId === tenantId ? found : null;
    },
    updateNotes: async (tenantId, id, notes) => {
      const found = contactRows.get(id);
      if (found?.tenantId === tenantId)
        contactRows.set(id, { ...found, notes });
    },
  };

  return { eventTypes, schedules, bookings, contacts };
}
