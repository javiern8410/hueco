import { defaultSchedule } from "../domain/availability";
import {
  type Booking,
  BookingNotFoundError,
  type BookingRequestInput,
  cancelBooking,
  parseBookingRequest,
  SlotUnavailableError,
} from "../domain/booking";
import type { EventType } from "../domain/event-type";
import { computeSlots, isSlotAvailable } from "../domain/slots";
import { MS_PER_MINUTE } from "../domain/time";
import type {
  BookingNotifier,
  BookingRepository,
  Clock,
  ContactRepository,
  EventTypeRepository,
  IdGenerator,
  ScheduleRepository,
  TenantContext,
  TokenGenerator,
} from "./ports";

export class EventTypeUnavailableError extends Error {
  constructor() {
    super("Event type not found or inactive");
    this.name = "EventTypeUnavailableError";
  }
}

export interface BookingDeps {
  eventTypes: EventTypeRepository;
  schedules: ScheduleRepository;
  bookings: BookingRepository;
  contacts: ContactRepository;
  notifier: BookingNotifier;
  clock: Clock;
  ids: IdGenerator;
  tokens: TokenGenerator;
  onNotifyError?: (error: unknown) => void;
}

export function makeBooking(deps: BookingDeps) {
  const { eventTypes, schedules, bookings, contacts, notifier, clock } = deps;

  async function scheduleOf(tenant: TenantContext) {
    return (
      (await schedules.find(tenant.id)) ?? defaultSchedule(tenant.timeZone)
    );
  }

  async function activeEventType(tenant: TenantContext, slug: string) {
    const eventType = await eventTypes.findBySlug(tenant.id, slug);
    if (!eventType?.active) throw new EventTypeUnavailableError();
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

      const contact = await contacts.upsertByEmail({
        id: deps.ids.next(),
        tenantId: tenant.id,
        email: request.email,
        name: request.name,
        phone: request.phone,
        notes: null,
        tags: [],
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
        attendee: {
          name: request.name,
          email: request.email,
          phone: request.phone,
        },
        notes: request.notes,
        attendeeTimeZone: request.timeZone,
        manageToken: deps.tokens.next(),
        cancelledAt: null,
        cancelReason: null,
        createdAt: now,
      };
      await bookings.create(booking);
      await notify(() =>
        notifier.bookingCreated({ booking, eventType, tenant }),
      );
      return booking;
    },

    /** For the attendee's manage link. Token mismatch looks like "not found". */
    async findByToken(id: string, token: string): Promise<Booking> {
      const booking = await bookings.findById(id);
      if (!booking || !safeEqual(booking.manageToken, token)) {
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
    if (eventType) {
      await notify(() =>
        notifier.bookingCancelled({ booking: cancelled, eventType, tenant }),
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
