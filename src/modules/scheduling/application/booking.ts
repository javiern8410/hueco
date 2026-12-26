import { z } from "zod";
import { type ActivityAction, formatWhen } from "../domain/activity";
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
import type { ScheduleWithExceptions } from "../domain/date-exceptions";
import type { EventType } from "../domain/event-type";
import { byLeastBusy, type Resource, whomPhrase } from "../domain/resource";
import {
  type BusyInterval,
  computeSlots,
  isSlotAvailable,
  type SlotRules,
} from "../domain/slots";
import {
  addDays,
  type LocalDate,
  MS_PER_MINUTE,
  zonedParts,
  zonedToUtc,
} from "../domain/time";
import { loadSchedule } from "./availability";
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
  ResourceRepository,
  ScheduleRepository,
  Sealer,
  TenantContext,
  TokenGenerator,
} from "./ports";
import { ensureResources } from "./resources";

/** A resource that does the service, with its own opening hours. */
interface Seat {
  readonly resource: Resource;
  readonly schedule: ScheduleWithExceptions;
}

/** One resource's busy time. */
const busyOf = (
  busy: readonly (BusyInterval & { readonly resourceId: string })[],
  resourceId: string,
) => busy.filter((interval) => interval.resourceId === resourceId);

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
  /** A resource of the tenant; empty: whichever is free. */
  resourceId?: string;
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
  resources: ResourceRepository;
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

  /** The week's hours with its closed days and special hours. */
  const scheduleOf = (tenant: TenantContext) =>
    loadSchedule(schedules, tenant, clock.now());

  async function activeEventType(tenant: TenantContext, slug: string) {
    const eventType = await eventTypes.findBySlug(tenant.id, slug);
    // Without a price it cannot be offered to consumers (RDL 1/2007 art. 97).
    if (!eventType?.active || !eventType.price)
      throw new EventTypeUnavailableError();
    return eventType;
  }

  const resourcesOf = (tenant: TenantContext) =>
    ensureResources(deps.resources, tenant.id, clock.now());

  /**
   * Who attends the booking, as the client is told ("con Lucía"): only when the
   * business lets clients choose and has more than one active resource.
   */
  async function whomFor(
    tenant: TenantContext,
    resourceId: string,
  ): Promise<string | null> {
    if (!tenant.clientsChooseResource) return null;
    const all = await resourcesOf(tenant);
    if (all.filter((r) => r.active).length < 2) return null;
    const resource = all.find((r) => r.id === resourceId);
    return resource ? whomPhrase(resource) : null;
  }

  /**
   * Who a client can pick for the service on the booking page, by position.
   * Empty when the business does not ask or only one resource does it.
   */
  async function choicesFor(
    tenant: TenantContext,
    eventType: EventType,
  ): Promise<Resource[]> {
    if (!tenant.clientsChooseResource) return [];
    const seats = await seatsFor(tenant, eventType);
    if (seats.length < 2) return [];
    return seats
      .map((seat) => seat.resource)
      .sort((a, b) => a.position - b.position);
  }

  /**
   * The active resources that do the service, each with its hours: the
   * business's, narrowed to its own week and without its days off.
   */
  async function seatsFor(
    tenant: TenantContext,
    eventType: EventType,
    only?: string,
  ): Promise<Seat[]> {
    const yesterday = addDays(
      zonedParts(clock.now(), tenant.timeZone).date,
      -1,
    );
    const [schedule, list, own, timeOff, links] = await Promise.all([
      scheduleOf(tenant),
      resourcesOf(tenant),
      deps.resources.listSchedules(tenant.id),
      deps.resources.listTimeOff(tenant.id, yesterday),
      deps.resources.listServiceLinks(tenant.id),
    ]);
    const does = (resource: Resource) => {
      const mine = links.filter((l) => l.resourceId === resource.id);
      return (
        mine.length === 0 || mine.some((l) => l.eventTypeId === eventType.id)
      );
    };
    return list
      .filter(
        (resource) =>
          resource.active &&
          does(resource) &&
          (only === undefined || resource.id === only),
      )
      .map((resource) => ({
        resource,
        schedule: {
          ...schedule,
          resource: {
            days: own.find((o) => o.resourceId === resource.id)?.days ?? null,
            timeOff: timeOff.filter((t) => t.resourceId === resource.id),
          },
        },
      }));
  }

  /** Busy time around the window, widened by the buffers, minus `exceptId`. */
  async function busyFor(
    tenant: TenantContext,
    eventType: EventType,
    from: Date,
    to: Date,
    exceptId?: string,
  ) {
    const margin =
      (eventType.bufferBeforeMinutes +
        eventType.bufferAfterMinutes +
        eventType.durationMinutes) *
      MS_PER_MINUTE;
    const busy = await bookings.listBusy(
      tenant.id,
      new Date(from.getTime() - margin),
      new Date(to.getTime() + margin),
    );
    return busy.filter((interval) => interval.bookingId !== exceptId);
  }

  /** Free start times in [from, to) on any resource that does the service. */
  async function slotsIn(
    tenant: TenantContext,
    eventType: EventType,
    rules: SlotRules,
    from: Date,
    to: Date,
    exceptId?: string,
    only?: string,
  ): Promise<Date[]> {
    const [seats, busy] = await Promise.all([
      seatsFor(tenant, eventType, only),
      busyFor(tenant, eventType, from, to, exceptId),
    ]);
    const now = clock.now();
    const times = new Set<number>();
    for (const seat of seats)
      for (const slot of computeSlots({
        schedule: seat.schedule,
        rules,
        busy: busyOf(busy, seat.resource.id),
        from,
        to,
        now,
      }))
        times.add(slot.getTime());
    return [...times].sort((a, b) => a - b).map((time) => new Date(time));
  }

  /**
   * The resources free at `start`, in the order to try them: `prefer` first
   * (the one a booking already has), then the least busy that day.
   */
  async function freeAt(
    tenant: TenantContext,
    eventType: EventType,
    rules: SlotRules,
    start: Date,
    options: { exceptId?: string; prefer?: string; only?: string } = {},
  ): Promise<Resource[]> {
    const day = zonedParts(start, tenant.timeZone).date;
    const from = zonedToUtc(day, 0, tenant.timeZone) ?? start;
    const to = zonedToUtc(addDays(day, 1), 0, tenant.timeZone) ?? start;
    const [seats, busy] = await Promise.all([
      seatsFor(tenant, eventType, options.only),
      busyFor(tenant, eventType, from, to, options.exceptId),
    ]);
    const now = clock.now();
    const free = seats
      .filter((seat) =>
        isSlotAvailable(
          {
            schedule: seat.schedule,
            rules,
            busy: busyOf(busy, seat.resource.id),
            now,
          },
          start,
        ),
      )
      .map((seat) => ({
        resource: seat.resource,
        bookings: busy.filter(
          (b) =>
            b.resourceId === seat.resource.id &&
            b.start >= from &&
            b.start < to,
        ).length,
      }));
    const ordered = byLeastBusy(free).map((c) => c.resource);
    const preferred = ordered.find((r) => r.id === options.prefer);
    return preferred
      ? [preferred, ...ordered.filter((r) => r !== preferred)]
      : ordered;
  }

  /**
   * Writes the booking on the first resource that takes it. If another client
   * takes it at the same instant, the database refuses and the next one is
   * tried; with none left, the slot is gone.
   */
  async function place(
    candidates: readonly Resource[],
    write: (resourceId: string) => Promise<Booking>,
  ): Promise<Booking> {
    for (const resource of candidates) {
      try {
        return await write(resource.id);
      } catch (error) {
        if (!(error instanceof SlotUnavailableError)) throw error;
      }
    }
    throw new SlotUnavailableError();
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

  async function notify(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      deps.onNotifyError?.(error);
    }
  }

  return {
    activeEventType,

    /**
     * Bookable start times in [from, to): on any resource, or on the one the
     * client picked (ignored unless it is one of the choices).
     */
    async slots(
      tenant: TenantContext,
      eventType: EventType,
      from: Date,
      to: Date,
      resourceId?: string,
    ): Promise<Date[]> {
      const only = resourceId
        ? (await choicesFor(tenant, eventType)).find((r) => r.id === resourceId)
        : undefined;
      return slotsIn(
        tenant,
        eventType,
        eventType,
        from,
        to,
        undefined,
        only?.id,
      );
    },

    /** "¿Con quién?" on the booking page: empty when it is not asked. */
    choices: choicesFor,

    /** Who attends the booking, as the client is told (or null). */
    withWhom: (tenant: TenantContext, booking: Booking) =>
      whomFor(tenant, booking.resourceId),

    async book(
      tenant: TenantContext,
      eventSlug: string,
      input: BookingRequestInput,
      /** Who the client picked, if the business lets them. */
      options: { resourceId?: string } = {},
    ): Promise<Booking> {
      const request = parseBookingRequest(input);
      const eventType = await activeEventType(tenant, eventSlug);
      const end = new Date(
        request.start.getTime() + eventType.durationMinutes * MS_PER_MINUTE,
      );
      // A pick counts only while the business asks; if the one picked is no
      // longer offered, the slot the client saw is gone.
      const choices = options.resourceId
        ? await choicesFor(tenant, eventType)
        : [];
      const picked = choices.find((r) => r.id === options.resourceId);
      if (choices.length > 0 && !picked) throw new SlotUnavailableError();
      const candidates = await freeAt(
        tenant,
        eventType,
        eventType,
        request.start,
        { only: picked?.id },
      );
      if (candidates.length === 0) throw new SlotUnavailableError();
      const now = clock.now();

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

      const draft: Omit<Booking, "resourceId"> = {
        id: deps.ids.next(),
        tenantId: tenant.id,
        eventTypeId: eventType.id,
        contactId: contact.id,
        startsAt: request.start,
        endsAt: end,
        resourceRequested: picked !== undefined,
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
      const booking = await place(candidates, async (resourceId) => {
        const placed = { ...draft, resourceId };
        await bookings.create(placed);
        return placed;
      });
      await log(
        tenant,
        booking,
        "booked_online",
        describe(tenant, eventType.title, booking.startsAt),
      );
      const withWhom = await whomFor(tenant, booking.resourceId);
      await notify(() =>
        notifier.bookingCreated(
          { booking, eventType, tenant, withWhom },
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
      resourceId?: string,
    ): Promise<Date[]> {
      const from = zonedToUtc(date, 0, tenant.timeZone);
      const to = zonedToUtc(addDays(date, 1), 0, tenant.timeZone);
      if (!from || !to) return [];
      return slotsIn(
        tenant,
        eventType,
        staffRules(tenant, eventType),
        from,
        to,
        exceptBookingId,
        resourceId,
      );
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
      const candidates = await freeAt(
        tenant,
        eventType,
        staffRules(tenant, eventType),
        start,
        { only: input.resourceId || undefined },
      );
      if (candidates.length === 0) throw new SlotUnavailableError();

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

      const draft: Omit<Booking, "resourceId"> = {
        id: deps.ids.next(),
        tenantId: tenant.id,
        eventTypeId: eventType.id,
        contactId: existing.id,
        startsAt: start,
        endsAt: new Date(
          start.getTime() + eventType.durationMinutes * MS_PER_MINUTE,
        ),
        resourceRequested: false,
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
      const booking = await place(candidates, async (resourceId) => {
        const placed = { ...draft, resourceId };
        await bookings.create(placed);
        return placed;
      });
      await log(
        tenant,
        booking,
        "booking_created",
        describe(tenant, eventType.title, booking.startsAt),
      );
      const withWhom = await whomFor(tenant, booking.resourceId);
      await notify(() =>
        notifier.bookingCreated(
          { booking, eventType, tenant, withWhom },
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
      const draft = rescheduleBooking(booking, parsed.data, clock.now());
      const eventType = await eventTypeOf(tenant, booking);
      const candidates = await freeAt(
        tenant,
        eventType,
        staffRules(tenant, eventType),
        draft.startsAt,
        { exceptId: id, prefer: booking.resourceId },
      );
      const moved = await place(candidates, async (resourceId) => {
        const placed = { ...draft, resourceId };
        await bookings.update(placed);
        return placed;
      });
      await log(
        tenant,
        moved,
        "booking_rescheduled",
        `${eventType.title} · de ${formatWhen(booking.startsAt, tenant.timeZone)} a ${formatWhen(moved.startsAt, tenant.timeZone)}`,
      );
      const withWhom = await whomFor(tenant, moved.resourceId);
      await notify(() =>
        notifier.bookingRescheduled(
          {
            booking: moved,
            eventType,
            tenant,
            withWhom,
            previousStartsAt: booking.startsAt,
            previousEndsAt: booking.endsAt,
          },
          { attendee: notifyAttendee, business: true },
        ),
      );
      return moved;
    },

    /**
     * The resources an upcoming booking could move to at its same time: active,
     * doing its service and free then. Its own resource is not included.
     */
    async resourcesFor(tenant: TenantContext, id: string): Promise<Resource[]> {
      const booking = await bookingInTenant(tenant, id);
      if (booking.status !== "confirmed" || booking.startsAt <= clock.now())
        return [];
      const eventType = await eventTypeOf(tenant, booking);
      const free = await freeAt(
        tenant,
        eventType,
        staffRules(tenant, eventType),
        booking.startsAt,
        { exceptId: id },
      );
      return free
        .filter((r) => r.id !== booking.resourceId)
        .sort((a, b) => a.position - b.position);
    },

    /**
     * Same time, another resource free then. The client is emailed only when
     * the business tells clients who attends them.
     */
    async changeResource(
      tenant: TenantContext,
      id: string,
      resourceId: string,
    ): Promise<Booking> {
      const booking = await bookingInTenant(tenant, id);
      if (booking.status !== "confirmed" || booking.startsAt <= clock.now())
        throw new BookingStateError("not_confirmed");
      if (booking.resourceId === resourceId) return booking;
      const eventType = await eventTypeOf(tenant, booking);
      const [target] = await freeAt(
        tenant,
        eventType,
        staffRules(tenant, eventType),
        booking.startsAt,
        { exceptId: id, only: resourceId },
      );
      if (!target) throw new SlotUnavailableError();
      const all = await resourcesOf(tenant);
      const from =
        all.find((r) => r.id === booking.resourceId)?.name ?? "otro puesto";
      const moved = { ...booking, resourceId: target.id };
      await bookings.update(moved);
      await log(
        tenant,
        moved,
        "booking_resource_changed",
        `${describe(tenant, eventType.title, booking.startsAt)} · de ${from} a ${target.name}`,
      );
      const withWhom = await whomFor(tenant, moved.resourceId);
      if (withWhom)
        await notify(() =>
          notifier.bookingResourceChanged({
            booking: moved,
            eventType,
            tenant,
            withWhom,
          }),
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
      const booking = await bookings.findInTenant(tenant.id, bookingId);
      // Whoever the client picked stays: only their free times.
      const only = booking?.resourceRequested ? booking.resourceId : undefined;
      return slotsIn(tenant, eventType, eventType, from, to, bookingId, only);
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
      const draft = rescheduleBooking(booking, parsed.data, now);
      if (draft.startsAt.getTime() === booking.startsAt.getTime())
        throw new SlotUnavailableError();
      const candidates = await freeAt(
        tenant,
        eventType,
        eventType,
        draft.startsAt,
        {
          exceptId: id,
          prefer: booking.resourceId,
          only: booking.resourceRequested ? booking.resourceId : undefined,
        },
      );
      const moved = await place(candidates, async (resourceId) => {
        const placed = { ...draft, resourceId };
        await bookings.update(placed);
        return placed;
      });
      await log(
        tenant,
        moved,
        "booking_rescheduled",
        `${eventType.title} · de ${formatWhen(booking.startsAt, tenant.timeZone)} a ${formatWhen(moved.startsAt, tenant.timeZone)} · por el cliente`,
      );
      const withWhom = await whomFor(tenant, moved.resourceId);
      await notify(() =>
        notifier.bookingRescheduled(
          {
            booking: moved,
            eventType,
            tenant,
            withWhom,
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
          await notifier.bookingReminder({
            booking,
            eventType,
            tenant,
            withWhom: await whomFor(tenant, booking.resourceId),
          });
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

    /** A local day's bookings that were not cancelled, by start time. */
    async day(tenant: TenantContext, date: LocalDate) {
      const from = zonedToUtc(date, 0, tenant.timeZone);
      const to = zonedToUtc(addDays(date, 1), 0, tenant.timeZone);
      if (!from || !to) return [];
      return bookings.listBetween(tenant.id, from, to);
    },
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
