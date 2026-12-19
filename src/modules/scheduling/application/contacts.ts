import { ContactNotFoundError, MAX_NOTES_LENGTH } from "../domain/contact";
import type { BookingRepository, Clock, ContactRepository } from "./ports";

export function makeContacts(deps: {
  contacts: ContactRepository;
  bookings: BookingRepository;
  clock: Clock;
}) {
  const { contacts, bookings, clock } = deps;
  return {
    list: (tenantId: string, search?: string) =>
      contacts.list(tenantId, {
        search: search?.trim() || undefined,
        now: clock.now(),
        limit: 200,
      }),

    async get(tenantId: string, id: string) {
      const contact = await contacts.findById(tenantId, id);
      if (!contact) throw new ContactNotFoundError();
      const history = await bookings.listByContact(tenantId, id);
      return { contact, bookings: history };
    },

    async updateNotes(tenantId: string, id: string, notes: string) {
      const contact = await contacts.findById(tenantId, id);
      if (!contact) throw new ContactNotFoundError();
      const value = notes.trim().slice(0, MAX_NOTES_LENGTH) || null;
      await contacts.updateNotes(tenantId, id, value);
    },
  };
}
