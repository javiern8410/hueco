import { z } from "zod";
import { type ActivityAction, formatWhen } from "../domain/activity";
import { defaultSchedule } from "../domain/availability";
import { dropsText } from "../domain/blocking";
import {
  attendeeCanChange,
  type Booking,
  BookingNotFoundError,
  type BookingRequestInput,
  BookingStateError,
  cancelBooking,
  manageLinkExpired,
  markAttended,
  markNoShow,
  normalizeInternalNote,
  parseBookingRequest,
  rescheduleBooking,
  SlotUnavailableError,
  tomorrowIn,
} from "../domain/booking";
import {
  type Contact,
  type ContactField,
  ContactRestrictedError,
  NO_CONSENT,
  parseContactDetails,
} from "../domain/contact";
import type { EventType } from "../domain/event-type";
import { computeSlots, isSlotAvailable, type SlotRules } from "../domain/slots";
import {
  addDays,
  type LocalDate,
  MS_PER_MINUTE,
  zonedToUtc,
} from "../domain/time";
import { makeBlocker } from "./blocker";
import { makeConsent } from "./consent";
import type {
  ActivityRepository,
  BlockedDataRepository,
  BookingNotifier,
  BookingRepository,
  Clock,
  ConsentRepository,
  ContactRepository,
  EventTypeRepository,
  IdGenerator,
  ScheduleRepository,
  Sealer,
  TenantContext,
  TokenGenerator,
} from "./ports";

export class EventTypeUnavailableError extends Error {
  constructor() {
    super("Event type not found or inactive");
    this.name = "EventTypeUnavailableError";
  }
}

export type StaffBookingField =
  | "eventTypeId"
  | "start"
  | "contactId"
  | ContactField;

export class InvalidStaffBookingError extends Error {
  constructor(readonly fields: Partial<Record<StaffBookingField, string>>) {
    super(`Invalid booking: ${Object.keys(fields).join(", ")}`);
    this.name = "InvalidStaffBookingError";
  }
}

/** A booking the team makes in the panel (a client who phoned or walked in). */
export interface StaffBookingInput {
  eventTypeId: string;
  /** ISO instant, one of staffSlots(). */
  start: string;
  /** An existing client. When empty, `contact` describes a new one. */
  contactId?: string;
  contact?: { name: string; email: string; phone: string };
  internalNote?: string;
  /** Send the client the usual confirmation email (if they have an address). */
  notifyAttendee: boolean;
}

/**
 * The team books inside opening hours, never over another booking and only
 * active services, without the minimum notice and up to the business's own
 * horizon (Tenant.panelMaxDaysAhead, 90 days by default) instead of the
 * service's.
 */
const staffRules = (
  tenant: TenantContext,
  eventType: EventType,
): SlotRules => ({
  ...eventType,
  minNoticeMinutes: 0,
  maxDaysAhead: tenant.panelMaxDaysAhead,
});

const isoInstant = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export interface BookingDeps {
  eventTypes: EventTypeRepository;
  schedules: ScheduleRepository;
  bookings: BookingRepository;
  contacts: ContactRepository;
  activity: ActivityRepository;
  consents: ConsentRepository;
  blocked: BlockedDataRepository;
  sealer: Sealer;
  notifier: BookingNotifier;
  clock: Clock;
  ids: IdGenerator;
  tokens: TokenGenerator;
  onNotifyError?: (error: unknown) => void;
}

export function makeBooking(deps: BookingDeps) {
  const { eventTypes, schedules, bookings, contacts, notifier, clock } = deps;
  const consent = makeConsent(deps);
  const block = makeBlocker(deps);

  /** Adds an entry to the client's activity. Bookings of erased clients have none. */
  async function log(
    tenant: TenantContext,
    booking: Booking,
    action: ActivityAction,
    detail: string,
  ) {
    if (!booking.contactId) return;
    await deps.activity.record({
      id: deps.ids.next(),
      tenantId: tenant.id,
      contactId: booking.contactId,
      actor: tenant.actor ?? null,
      action,
      detail,
      createdAt: clock.now(),
    });
  }

  /** For the log only: a deleted service must not block the action. */
  const titleOf = async (tenant: TenantContext, booking: Booking) =>
    (await eventTypes.findById(tenant.id, booking.eventTypeId))?.title ??
    "Cita";

  /** "Sesión · lun 4 ene, 9:00", in the business's time zone. */
  const describe = (tenant: TenantContext, title: string, at: Date) =>
    `${title} · ${formatWhen(at, tenant.timeZone)}`;

  async function scheduleOf(tenant: TenantContext) {
    return (
      (await schedules.find(tenant.id)) ?? defaultSchedule(tenant.timeZone)
    );
  }

  async function activeEventType(tenant: TenantContext, slug: string) {
    const eventType = await eventTypes.findBySlug(tenant.id, slug);
    // Without a price it cannot be offered to consumers (RDL 1/2007 art. 97).
    if (!eventType?.active || !eventType.price)
      throw new EventTypeUnavailableError();
    return eventType;
  }

  /** Busy time around the window, widened by the buffers. */
  async function busyFor(
    tenant: TenantContext,
    eventType: EventType,
    from: Date,
    to: Date,
  ) {
    const margin =
      (eventType.bufferBeforeMinutes +
        eventType.bufferAfterMinutes +
        eventType.durationMinutes) *
      MS_PER_MINUTE;
    return bookings.listBusy(
      tenant.id,
      new Date(from.getTime() - margin),
      new Date(to.getTime() + margin),
    );
  }

  /** Busy time around the window, minus the booking being moved (if any). */
  async function busyExcept(
    tenant: TenantContext,
    eventType: EventType,
    from: Date,
    to: Date,
    exceptId?: string,
  ) {
    const busy = await busyFor(tenant, eventType, from, to);
    return busy.filter((interval) => interval.bookingId !== exceptId);
  }

  async function bookingInTenant(tenant: TenantContext, id: string) {
    const booking = await bookings.findInTenant(tenant.id, id);
    if (!booking) throw new BookingNotFoundError();
    return booking;
  }

  async function eventTypeOf(tenant: TenantContext, booking: Booking) {
    const eventType = await eventTypes.findById(tenant.id, booking.eventTypeId);
    if (!eventType) throw new BookingNotFoundError();
    return eventType;
  }

  async function staffAvailable(
    tenant: TenantContext,
    eventType: EventType,
    start: Date,
    exceptId?: string,
  ) {
    const end = new Date(
      start.getTime() + eventType.durationMinutes * MS_PER_MINUTE,
    );
    const [schedule, busy] = await Promise.all([
      scheduleOf(tenant),
      busyExcept(tenant, eventType, start, end, exceptId),
    ]);
    return isSlotAvailable(
      {
        schedule,
        rules: staffRules(tenant, eventType),
        busy,
        now: clock.now(),
      },
      start,
    );
  }

  async function notify(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      deps.onNotifyError?.(error);
    }
  }

  return {
    activeEventType,

    /** Bookable start times in [from, to). */
    async slots(
      tenant: TenantContext,
      eventType: EventType,
      from: Date,
      to: Date,
    ): Promise<Date[]> {
      const [schedule, busy] = await Promise.all([
        scheduleOf(tenant),
        busyFor(tenant, eventType, from, to),
      ]);
      return computeSlots({
        schedule,
        rules: eventType,
        busy,
        from,
        to,
        now: clock.now(),
      });
    },

    async book(
      tenant: TenantContext,
      eventSlug: string,
      input: BookingRequestInput,
    ): Promise<Booking> {
      const request = parseBookingRequest(input);
      const eventType = await activeEventType(tenant, eventSlug);
      const end = new Date(
        request.start.getTime() + eventType.durationMinutes * MS_PER_MINUTE,
      );
      const [schedule, busy] = await Promise.all([
        scheduleOf(tenant),
        busyFor(tenant, eventType, request.start, end),
      ]);
      const now = clock.now();
      if (
        !isSlotAvailable(
          { schedule, rules: eventType, busy, now },
          request.start,
        )
      ) {
        throw new SlotUnavailableError();
      }

      // A card whose use is limited (RGPD art. 18) is not touched or used
      // until the business settles the request, as in the panel.
      const known = await contacts.findByEmail(tenant.id, request.email);
      if (known?.restrictedAt) throw new ContactRestrictedError();

      const contact = await contacts.upsertByEmail({
        id: deps.ids.next(),
        tenantId: tenant.id,
        email: request.email,
        name: request.name,
        phone: request.phone,
        notes: null,
        tags: [],
        marketingConsent: NO_CONSENT,
        restrictedAt: null,
        createdAt: now,
      });

      const booking: Booking = {
        id: deps.ids.next(),
        tenantId: tenant.id,
        eventTypeId: eventType.id,
        contactId: contact.id,
        startsAt: request.start,
        endsAt: end,
        status: "confirmed",
        source: "online",
        attendee: {
          name: request.name,
          email: request.email,
          phone: request.phone,
        },
        notes: request.notes,
        internalNote: null,
        attendeeTimeZone: request.timeZone,
        manageToken: deps.tokens.next(),
        cancelledAt: null,
        cancelReason: null,
        createdAt: now,
      };
      await bookings.create(booking);
      await log(
        tenant,
        booking,
        "booked_online",
        describe(tenant, eventType.title, booking.startsAt),
      );
      await notify(() =>
        notifier.bookingCreated(
          { booking, eventType, tenant },
          { attendee: true, business: true },
        ),
      );
      // Not ticking it is not a withdrawal. A "yes" counts once confirmed.
      if (request.marketingConsent)
        await notify(() => consent.requestOnline(tenant, contact));
      return booking;
    },

    /**
     * Free start times on a local date (in the business's time zone) for a
     * booking made by the team. `exceptBookingId` frees that booking's own
     * time, for rescheduling it.
     */
    async staffSlots(
      tenant: TenantContext,
      eventType: EventType,
      date: LocalDate,
      exceptBookingId?: string,
    ): Promise<Date[]> {
      const from = zonedToUtc(date, 0, tenant.timeZone);
      const to = zonedToUtc(addDays(date, 1), 0, tenant.timeZone);
      if (!from || !to) return [];
      const [schedule, busy] = await Promise.all([
        scheduleOf(tenant),
        busyExcept(tenant, eventType, from, to, exceptBookingId),
      ]);
      return computeSlots({
        schedule,
        rules: staffRules(tenant, eventType),
        busy,
        from,
        to,
        now: clock.now(),
      });
    },

    /** A booking made by the team from the panel. */
    async bookByStaff(
      tenant: TenantContext,
      input: StaffBookingInput,
    ): Promise<Booking> {
      const fields: Partial<Record<StaffBookingField, string>> = {};
      const found = input.eventTypeId
        ? await eventTypes.findById(tenant.id, input.eventTypeId)
        : null;
      // Hidden services are not offered: not online, not from the panel.
      const eventType = found?.active ? found : null;
      if (!eventType) fields.eventTypeId = "Elige un servicio";
      const parsedStart = isoInstant.safeParse(input.start);
      if (!parsedStart.success) fields.start = "Elige una hora";

      let existing: Contact | null = null;
      let details = null;
      if (input.contactId) {
        existing = await contacts.findById(tenant.id, input.contactId);
        if (!existing) fields.contactId = "Elige un cliente";
      } else {
        const parsed = parseContactDetails({
          name: input.contact?.name ?? "",
          email: input.contact?.email ?? "",
          phone: input.contact?.phone ?? "",
          tags: "",
        });
        if (parsed.ok) details = parsed.value;
        else Object.assign(fields, parsed.fields);
      }
      if (Object.keys(fields).length > 0 || !eventType || !parsedStart.success)
        throw new InvalidStaffBookingError(fields);

      const start = parsedStart.data;
      if (!(await staffAvailable(tenant, eventType, start)))
        throw new SlotUnavailableError();

      const now = clock.now();
      if (!existing && details) {
        // A new client whose email is already on file is that client.
        existing = details.email
          ? await contacts.findByEmail(tenant.id, details.email)
          : null;
        if (!existing) {
          existing = {
            id: deps.ids.next(),
            tenantId: tenant.id,
            ...details,
            notes: null,
            marketingConsent: NO_CONSENT,
            restrictedAt: null,
            createdAt: now,
          };
          await contacts.create(existing);
          await deps.activity.record({
            id: deps.ids.next(),
            tenantId: tenant.id,
            contactId: existing.id,
            actor: tenant.actor ?? null,
            action: "contact_created",
            detail: "Al dar una cita en el panel",
            createdAt: now,
          });
        }
      }
      if (!existing) throw new InvalidStaffBookingError(fields);
      if (existing.restrictedAt)
        throw new InvalidStaffBookingError({
          contactId: "El uso de los datos de este cliente está limitado",
        });

      const booking: Booking = {
        id: deps.ids.next(),
        tenantId: tenant.id,
        eventTypeId: eventType.id,
        contactId: existing.id,
        startsAt: start,
        endsAt: new Date(
          start.getTime() + eventType.durationMinutes * MS_PER_MINUTE,
        ),
        status: "confirmed",
        source: "panel",
        attendee: {
          name: existing.name,
          email: existing.email,
          phone: existing.phone,
        },
        notes: null,
        internalNote: normalizeInternalNote(input.internalNote ?? ""),
        attendeeTimeZone: tenant.timeZone,
        manageToken: deps.tokens.next(),
        cancelledAt: null,
        cancelReason: null,
        createdAt: now,
      };
      await bookings.create(booking);
      await log(
        tenant,
        booking,
        "booking_created",
        describe(tenant, eventType.title, booking.startsAt),
      );
      await notify(() =>
        notifier.bookingCreated(
          { booking, eventType, tenant },
          // The business always gets a copy, so the team stays informed.
          { attendee: input.notifyAttendee, business: true },
        ),
      );
      return booking;
    },

    /**
     * Upcoming bookings of a service, to warn before hiding it: hiding stops
     * new bookings but keeps these.
     */
    pendingForEventType: (tenantId: string, eventTypeId: string) =>
      bookings.countPending(tenantId, eventTypeId, clock.now()),

    /** A booking of the tenant, with its service, for the panel. */
    async get(tenant: TenantContext, id: string) {
      const booking = await bookingInTenant(tenant, id);
      return { booking, eventType: await eventTypeOf(tenant, booking) };
    },

    /** Moves an upcoming booking to another free time (same service). */
    async reschedule(
      tenant: TenantContext,
      id: string,
      start: string,
      notifyAttendee: boolean,
    ): Promise<Booking> {
      const booking = await bookingInTenant(tenant, id);
      const parsed = isoInstant.safeParse(start);
      if (!parsed.success)
        throw new InvalidStaffBookingError({ start: "Elige una hora" });
      const moved = rescheduleBooking(booking, parsed.data, clock.now());
      const eventType = await eventTypeOf(tenant, booking);
      if (!(await staffAvailable(tenant, eventType, moved.startsAt, id)))
        throw new SlotUnavailableError();
      await bookings.update(moved);
      await log(
        tenant,
        moved,
        "booking_rescheduled",
        `${eventType.title} · de ${formatWhen(booking.startsAt, tenant.timeZone)} a ${formatWhen(moved.startsAt, tenant.timeZone)}`,
      );
      await notify(() =>
        notifier.bookingRescheduled(
          {
            booking: moved,
            eventType,
            tenant,
            previousStartsAt: booking.startsAt,
            previousEndsAt: booking.endsAt,
          },
          { attendee: notifyAttendee, business: true },
        ),
      );
      return moved;
    },

    /** Free times to move the client's own booking to (the service's rules). */
    async attendeeSlots(
      tenant: TenantContext,
      eventType: EventType,
      from: Date,
      to: Date,
      bookingId: string,
    ): Promise<Date[]> {
      const [schedule, busy] = await Promise.all([
        scheduleOf(tenant),
        busyExcept(tenant, eventType, from, to, bookingId),
      ]);
      return computeSlots({
        schedule,
        rules: eventType,
        busy,
        from,
        to,
        now: clock.now(),
      });
    },

    /**
     * The client moves their booking from their link, to a time anyone could
     * book online, until the service's minimum notice.
     */
    async rescheduleByAttendee(
      tenant: TenantContext,
      id: string,
      token: string,
      start: string,
    ): Promise<Booking> {
      const booking = await bookings.findById(id);
      if (
        !booking ||
        booking.tenantId !== tenant.id ||
        !safeEqual(booking.manageToken, token)
      )
        throw new BookingNotFoundError();
      const eventType = await eventTypes.findById(
        tenant.id,
        booking.eventTypeId,
      );
      if (!eventType?.active || !eventType.price)
        throw new EventTypeUnavailableError();
      const now = clock.now();
      if (
        booking.status === "confirmed" &&
        !attendeeCanChange(booking, eventType.minNoticeMinutes, now)
      )
        throw new BookingStateError("too_late");
      const parsed = isoInstant.safeParse(start);
      if (!parsed.success) throw new SlotUnavailableError();
      const moved = rescheduleBooking(booking, parsed.data, now);
      const [schedule, busy] = await Promise.all([
        scheduleOf(tenant),
        busyExcept(tenant, eventType, moved.startsAt, moved.endsAt, id),
      ]);
      if (
        moved.startsAt.getTime() === booking.startsAt.getTime() ||
        !isSlotAvailable(
          { schedule, rules: eventType, busy, now },
          moved.startsAt,
        )
      )
        throw new SlotUnavailableError();
      await bookings.update(moved);
      await log(
        tenant,
        moved,
        "booking_rescheduled",
        `${eventType.title} · de ${formatWhen(booking.startsAt, tenant.timeZone)} a ${formatWhen(moved.startsAt, tenant.timeZone)} · por el cliente`,
      );
      await notify(() =>
        notifier.bookingRescheduled(
          {
            booking: moved,
            eventType,
            tenant,
            previousStartsAt: booking.startsAt,
            previousEndsAt: booking.endsAt,
          },
          { attendee: true, business: true },
        ),
      );
      return moved;
    },

    /**
     * Emails tomorrow's clients (in the business's time zone), once per start
     * time. Leaves out clients whose data is limited (RGPD art. 18).
     */
    async sendReminders(
      tenant: TenantContext,
    ): Promise<{ sent: number; failed: number }> {
      const { from, to } = tomorrowIn(clock.now(), tenant.timeZone);
      let sent = 0;
      let failed = 0;
      for (const booking of await bookings.listToRemind(tenant.id, from, to)) {
        if (booking.contactId) {
          const contact = await contacts.findById(tenant.id, booking.contactId);
          if (contact?.restrictedAt) continue;
        }
        const eventType = await eventTypes.findById(
          tenant.id,
          booking.eventTypeId,
        );
        if (!eventType) continue;
        try {
          await notifier.bookingReminder({ booking, eventType, tenant });
          await bookings.markReminded(tenant.id, booking.id, booking.startsAt);
          sent += 1;
        } catch (error) {
          // One failure must not stop the other reminders.
          failed += 1;
          deps.onNotifyError?.(error);
        }
      }
      return { sent, failed };
    },

    /** The client did not come. */
    async markNoShow(tenant: TenantContext, id: string): Promise<Booking> {
      const booking = await bookingInTenant(tenant, id);
      const updated = markNoShow(booking, clock.now());
      await bookings.update(updated);
      const title = await titleOf(tenant, booking);
      await log(
        tenant,
        updated,
        "booking_no_show",
        describe(tenant, title, booking.startsAt),
      );
      return updated;
    },

    /** Undo "did not come". */
    async markAttended(tenant: TenantContext, id: string): Promise<Booking> {
      const booking = await bookingInTenant(tenant, id);
      const updated = markAttended(booking);
      await bookings.update(updated);
      const title = await titleOf(tenant, booking);
      await log(
        tenant,
        updated,
        "booking_attended",
        describe(tenant, title, booking.startsAt),
      );
      return updated;
    },

    async setInternalNote(
      tenant: TenantContext,
      id: string,
      note: string,
    ): Promise<Booking> {
      const booking = await bookingInTenant(tenant, id);
      const updated = { ...booking, internalNote: normalizeInternalNote(note) };
      if (updated.internalNote === booking.internalNote) return booking;
      // Sealed first: a failure in between leaves a copy too many, not one less.
      if (
        booking.internalNote &&
        dropsText(booking.internalNote, updated.internalNote)
      )
        await deps.blocked.add(
          block(tenant.id, "rectification", {
            contact: booking.contactId ? { id: booking.contactId } : undefined,
            bookingNote: { bookingId: id, internalNote: booking.internalNote },
          }),
        );
      await bookings.update(updated);
      const title = await titleOf(tenant, booking);
      // That it changed, not what it says.
      await log(
        tenant,
        updated,
        "booking_note",
        describe(tenant, title, booking.startsAt),
      );
      return updated;
    },

    /** For the attendee's manage link. Token mismatch looks like "not found". */
    async findByToken(id: string, token: string): Promise<Booking> {
      const booking = await bookings.findById(id);
      if (
        !booking ||
        !safeEqual(booking.manageToken, token) ||
        manageLinkExpired(booking, clock.now())
      ) {
        throw new BookingNotFoundError();
      }
      return booking;
    },

    async cancelByAttendee(
      tenant: TenantContext,
      id: string,
      token: string,
      reason: string | null,
    ): Promise<Booking> {
      const booking = await bookings.findById(id);
      if (
        !booking ||
        booking.tenantId !== tenant.id ||
        !safeEqual(booking.manageToken, token)
      ) {
        throw new BookingNotFoundError();
      }
      return cancel(tenant, booking, reason);
    },

    async cancelByTenant(
      tenant: TenantContext,
      id: string,
      reason: string | null,
    ): Promise<Booking> {
      const booking = await bookings.findInTenant(tenant.id, id);
      if (!booking) throw new BookingNotFoundError();
      return cancel(tenant, booking, reason);
    },

    list: bookings.list.bind(bookings),
  };

  async function cancel(
    tenant: TenantContext,
    booking: Booking,
    reason: string | null,
  ) {
    const cancelled = cancelBooking(booking, clock.now(), reason);
    await bookings.update(cancelled);
    const eventType = await eventTypes.findById(tenant.id, booking.eventTypeId);
    await log(
      tenant,
      cancelled,
      "booking_cancelled",
      describe(tenant, eventType?.title ?? "Cita", booking.startsAt) +
        (tenant.actor ? "" : " · por el cliente"),
    );
    if (eventType) {
      await notify(() =>
        notifier.bookingCancelled(
          { booking: cancelled, eventType, tenant },
          { attendee: true, business: true },
        ),
      );
    }
    return cancelled;
  }
}

/** Constant-time comparison, so response time does not leak the token. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
