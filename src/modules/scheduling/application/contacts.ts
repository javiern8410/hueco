import {
  type ContactDetails,
  ContactEmailTakenError,
  ContactNotFoundError,
  MAX_NOTES_LENGTH,
} from "../domain/contact";
import type {
  BookingRepository,
  Clock,
  ContactRepository,
  IdGenerator,
} from "./ports";

/** Enough for any small business; the CSV export uses it too. */
const EXPORT_LIMIT = 10_000;

const cleanNotes = (notes: string | null | undefined) =>
  notes?.trim().slice(0, MAX_NOTES_LENGTH) || null;

export function makeContacts(deps: {
  contacts: ContactRepository;
  bookings: BookingRepository;
  clock: Clock;
  ids: IdGenerator;
}) {
  const { contacts, bookings, clock, ids } = deps;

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
      const contact = await contacts.findById(tenantId, id);
      if (!contact) throw new ContactNotFoundError();
      const history = await bookings.listByContact(tenantId, id);
      return { contact, bookings: history };
    },

    /** A client added by hand (they called or came in). Returns the new id. */
    async create(
      tenantId: string,
      details: ContactDetails,
      notes?: string | null,
    ): Promise<string> {
      await assertEmailFree(tenantId, details.email);
      const id = ids.next();
      await contacts.create({
        id,
        tenantId,
        ...details,
        notes: cleanNotes(notes),
        createdAt: clock.now(),
      });
      return id;
    },

    async update(tenantId: string, id: string, details: ContactDetails) {
      const contact = await contacts.findById(tenantId, id);
      if (!contact) throw new ContactNotFoundError();
      await assertEmailFree(tenantId, details.email, id);
      await contacts.update(tenantId, id, details);
    },

    async updateNotes(tenantId: string, id: string, notes: string) {
      const contact = await contacts.findById(tenantId, id);
      if (!contact) throw new ContactNotFoundError();
      await contacts.updateNotes(tenantId, id, cleanNotes(notes));
    },
  };
}
