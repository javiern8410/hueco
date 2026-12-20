import type { ActivityAction, Actor } from "../domain/activity";
import {
  type Contact,
  type ContactDetails,
  ContactEmailTakenError,
  ContactHasPendingBookingsError,
  ContactNotFoundError,
  confirmsErasure,
  ErasureNotConfirmedError,
  InvalidMergeError,
  likelyDuplicate,
  MAX_NOTES_LENGTH,
  mergeContacts,
  NO_CONSENT,
} from "../domain/contact";
import type {
  ActivityRepository,
  BookingRepository,
  Clock,
  ContactRepository,
  IdGenerator,
} from "./ports";

/** Enough for any small business; the CSV export uses it too. */
const EXPORT_LIMIT = 10_000;
/** The card shows the latest entries; older ones are kept. */
const ACTIVITY_SHOWN = 50;

const cleanNotes = (notes: string | null | undefined) =>
  notes?.trim().slice(0, MAX_NOTES_LENGTH) || null;

/** Which fields changed, by their label, never their values. */
function changedFields(before: Contact, after: ContactDetails): string | null {
  const labels: string[] = [];
  if (before.name !== after.name) labels.push("nombre");
  if (before.email !== after.email) labels.push("correo");
  if (before.phone !== after.phone) labels.push("teléfono");
  if (before.tags.join("\u0000") !== after.tags.join("\u0000"))
    labels.push("etiquetas");
  return labels.length ? labels.join(", ") : null;
}

export function makeContacts(deps: {
  contacts: ContactRepository;
  bookings: BookingRepository;
  activity: ActivityRepository;
  clock: Clock;
  ids: IdGenerator;
}) {
  const { contacts, bookings, activity, clock, ids } = deps;

  async function assertEmailFree(
    tenantId: string,
    email: string | null,
    selfId?: string,
  ) {
    if (!email) return;
    const existing = await contacts.findByEmail(tenantId, email);
    if (existing && existing.id !== selfId)
      throw new ContactEmailTakenError(existing.id);
  }

  async function found(tenantId: string, id: string) {
    const contact = await contacts.findById(tenantId, id);
    if (!contact) throw new ContactNotFoundError();
    return contact;
  }

  const log = (
    tenantId: string,
    contactId: string,
    actor: Actor | null,
    action: ActivityAction,
    detail: string | null = null,
  ) =>
    activity.record({
      id: ids.next(),
      tenantId,
      contactId,
      actor,
      action,
      detail,
      createdAt: clock.now(),
    });

  async function pendingOf(tenantId: string, id: string) {
    const now = clock.now();
    return (await bookings.listByContact(tenantId, id)).filter(
      (b) => b.status === "confirmed" && b.endsAt > now,
    ).length;
  }

  return {
    list: (tenantId: string, filters: { search?: string; tag?: string } = {}) =>
      contacts.list(tenantId, {
        search: filters.search?.trim() || undefined,
        tag: filters.tag?.trim() || undefined,
        now: clock.now(),
        limit: 200,
      }),

    /** Every contact, for the CSV export. */
    exportAll: (tenantId: string) =>
      contacts.list(tenantId, { now: clock.now(), limit: EXPORT_LIMIT }),

    tags: (tenantId: string) => contacts.listTags(tenantId),

    async get(tenantId: string, id: string) {
      const contact = await found(tenantId, id);
      const [history, log] = await Promise.all([
        bookings.listByContact(tenantId, id),
        activity.listByContact(tenantId, id, ACTIVITY_SHOWN),
      ]);
      return { contact, bookings: history, activity: log };
    },

    /** A client added by hand (they called or came in). Returns the new id. */
    async create(
      tenantId: string,
      details: ContactDetails,
      notes?: string | null,
      actor: Actor | null = null,
    ): Promise<string> {
      await assertEmailFree(tenantId, details.email);
      const id = ids.next();
      await contacts.create({
        id,
        tenantId,
        ...details,
        notes: cleanNotes(notes),
        marketingConsent: NO_CONSENT,
        createdAt: clock.now(),
      });
      await log(tenantId, id, actor, "contact_created", "Añadida en el panel");
      return id;
    },

    async update(
      tenantId: string,
      id: string,
      details: ContactDetails,
      actor: Actor | null = null,
    ) {
      const contact = await found(tenantId, id);
      await assertEmailFree(tenantId, details.email, id);
      await contacts.update(tenantId, id, details);
      const changed = changedFields(contact, details);
      if (changed) await log(tenantId, id, actor, "contact_updated", changed);
    },

    async updateNotes(
      tenantId: string,
      id: string,
      notes: string,
      actor: Actor | null = null,
    ) {
      const contact = await found(tenantId, id);
      const cleaned = cleanNotes(notes);
      if (cleaned === contact.notes) return;
      await contacts.updateNotes(tenantId, id, cleaned);
      await log(tenantId, id, actor, "notes_updated");
    },

    /**
     * Records the client's answer about marketing emails, given to the team
     * (in person, by phone or in writing). Online, they tick it when booking.
     */
    async setConsent(
      tenantId: string,
      id: string,
      given: boolean,
      actor: Actor | null = null,
    ) {
      const contact = await found(tenantId, id);
      if (contact.marketingConsent.given === given) return;
      await contacts.setConsent(tenantId, id, {
        given,
        at: clock.now(),
        source: "panel",
      });
      await log(
        tenantId,
        id,
        actor,
        given ? "consent_given" : "consent_withdrawn",
        "Registrado por el equipo",
      );
    },

    /** Other cards that look like the same person, for merging. */
    async duplicatesOf(tenantId: string, id: string) {
      const contact = await found(tenantId, id);
      const all = await contacts.list(tenantId, {
        now: clock.now(),
        limit: EXPORT_LIMIT,
      });
      return all.filter((c) => c.id !== id && likelyDuplicate(contact, c));
    },

    /** The card that merging `removeId` into `keepId` would leave. */
    async previewMerge(tenantId: string, keepId: string, removeId: string) {
      if (keepId === removeId) throw new InvalidMergeError();
      const [keep, remove] = await Promise.all([
        found(tenantId, keepId),
        contacts.findById(tenantId, removeId),
      ]);
      if (!remove) throw new InvalidMergeError();
      return { keep, remove, merged: mergeContacts(keep, remove) };
    },

    /**
     * Joins two cards of the same person: bookings and activity move to
     * `keepId`, the gaps are filled from the other card, which is deleted.
     */
    async merge(
      tenantId: string,
      keepId: string,
      removeId: string,
      actor: Actor | null = null,
    ): Promise<Contact> {
      const { remove, merged } = await this.previewMerge(
        tenantId,
        keepId,
        removeId,
      );
      await contacts.merge(tenantId, merged, removeId);
      // The other card's name only: it is the same person.
      await log(
        tenantId,
        keepId,
        actor,
        "contact_merged",
        `Con la ficha «${remove.name}»`,
      );
      return merged;
    },

    /** How many upcoming bookings block erasing the card. */
    pendingBookings: (tenantId: string, id: string) => pendingOf(tenantId, id),

    /**
     * Right to erasure (RGPD art. 17): deletes the card and its activity and
     * strips the client's data from their past bookings, which stay as
     * anonymous history for the business's figures. Upcoming bookings must be
     * cancelled first. `typedName` must match the client's name.
     */
    async erase(tenantId: string, id: string, typedName: string) {
      const contact = await found(tenantId, id);
      if (!confirmsErasure(typedName, contact.name))
        throw new ErasureNotConfirmedError();
      const pending = await pendingOf(tenantId, id);
      if (pending > 0) throw new ContactHasPendingBookingsError(pending);
      await contacts.erase(tenantId, id);
    },
  };
}
