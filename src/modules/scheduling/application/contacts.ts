import type { ActivityAction, Actor } from "../domain/activity";
import { addMonths, type BlockReason, dropsText } from "../domain/blocking";
import {
  BUSINESS_ACTIVITY_YEARS,
  type BusinessAction,
  type TeamAction,
} from "../domain/business-activity";
import {
  type Contact,
  type ContactDetails,
  ContactEmailTakenError,
  ContactHasPendingBookingsError,
  ContactNotFoundError,
  ContactRestrictedError,
  confirmsErasure,
  ErasureNotConfirmedError,
  InvalidMergeError,
  likelyDuplicate,
  MAX_NOTES_LENGTH,
  mergeContacts,
  NO_CONSENT,
} from "../domain/contact";
import { makeBlocker } from "./blocker";
import type {
  ActivityRepository,
  BlockedDataRepository,
  BookingRepository,
  BusinessActivityRepository,
  Clock,
  ConsentRepository,
  ContactRepository,
  IdGenerator,
  Sealer,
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
  businessActivity: BusinessActivityRepository;
  consents: ConsentRepository;
  blocked: BlockedDataRepository;
  sealer: Sealer;
  clock: Clock;
  ids: IdGenerator;
}) {
  const { contacts, bookings, activity, consents, clock, ids } = deps;

  const block = makeBlocker(deps);

  /** All the app holds about a client. */
  async function everything(contact: Contact) {
    const { tenantId, id } = contact;
    const [history, log, consent] = await Promise.all([
      bookings.listByContact(tenantId, id),
      activity.listByContact(tenantId, id, EXPORT_LIMIT),
      consents.listByContact(tenantId, id),
    ]);
    return { contact, bookings: history, activity: log, consent };
  }

  /** The business's own log: who erased or exported, never whose data. */
  const logBusiness = (
    tenantId: string,
    actor: Actor | null,
    action: BusinessAction,
    detail: string | null = null,
  ) =>
    deps.businessActivity.record({
      id: ids.next(),
      tenantId,
      actor,
      action,
      detail,
      createdAt: clock.now(),
    });

  const eraseAndBlock = async (contact: Contact, reason: BlockReason) =>
    contacts.erase(
      contact.tenantId,
      contact.id,
      block(contact.tenantId, reason, await everything(contact)),
    );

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

  /** For anything that uses or changes the card, other than keeping it. */
  async function usable(tenantId: string, id: string) {
    const contact = await found(tenantId, id);
    if (contact.restrictedAt) throw new ContactRestrictedError();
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
      const [history, log, consent] = await Promise.all([
        bookings.listByContact(tenantId, id),
        activity.listByContact(tenantId, id, ACTIVITY_SHOWN),
        consents.listByContact(tenantId, id),
      ]);
      return { contact, bookings: history, activity: log, consent };
    },

    /** One client's data, to answer a request for access or portability. */
    async dataOf(tenantId: string, id: string, actor: Actor | null = null) {
      const data = await everything(await found(tenantId, id));
      await log(tenantId, id, actor, "data_exported");
      return data;
    },

    /** Everything about every client, for leaving or moving elsewhere. */
    async allData(tenantId: string) {
      const list = await contacts.list(tenantId, {
        now: clock.now(),
        limit: EXPORT_LIMIT,
      });
      const all = [];
      for (const contact of list) all.push(await everything(contact));
      return all;
    },

    /** Limits the use of the card while a request is settled (RGPD art. 18). */
    async setRestricted(
      tenantId: string,
      id: string,
      restricted: boolean,
      actor: Actor | null = null,
    ) {
      const contact = await found(tenantId, id);
      if (Boolean(contact.restrictedAt) === restricted) return;
      await contacts.setRestricted(
        tenantId,
        id,
        restricted ? clock.now() : null,
      );
      await log(
        tenantId,
        id,
        actor,
        restricted ? "contact_restricted" : "contact_unrestricted",
      );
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
        restrictedAt: null,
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
      const contact = await usable(tenantId, id);
      await assertEmailFree(tenantId, details.email, id);
      // Only what stops being true is blocked: filling a gap corrects nothing.
      const old = {
        ...(contact.name !== details.name && { name: contact.name }),
        ...(contact.email &&
          contact.email !== details.email && { email: contact.email }),
        ...(contact.phone &&
          contact.phone !== details.phone && { phone: contact.phone }),
      };
      await contacts.update(
        tenantId,
        id,
        details,
        Object.keys(old).length > 0
          ? block(tenantId, "rectification", { contact: { id, ...old } })
          : null,
      );
      // The permission was for the old address.
      if (contact.marketingConsent.given && contact.email !== details.email) {
        await contacts.setConsent(tenantId, id, {
          given: false,
          at: clock.now(),
          source: "panel",
        });
        await consents.record({
          id: ids.next(),
          tenantId,
          contactId: id,
          kind: "withdrawn",
          source: "panel",
          text: null,
          email: contact.email,
          token: null,
          actorName: actor?.name ?? null,
          createdAt: clock.now(),
        });
        await log(
          tenantId,
          id,
          actor,
          "consent_withdrawn",
          "Al cambiar el correo: hay que pedirlo de nuevo",
        );
      }
      const changed = changedFields(contact, details);
      if (changed) await log(tenantId, id, actor, "contact_updated", changed);
    },

    async updateNotes(
      tenantId: string,
      id: string,
      notes: string,
      actor: Actor | null = null,
    ) {
      const contact = await usable(tenantId, id);
      const cleaned = cleanNotes(notes);
      if (cleaned === contact.notes) return;
      await contacts.updateNotes(
        tenantId,
        id,
        cleaned,
        dropsText(contact.notes, cleaned)
          ? block(tenantId, "rectification", {
              contact: { id, notes: contact.notes },
            })
          : null,
      );
      await log(tenantId, id, actor, "notes_updated");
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
        usable(tenantId, keepId),
        contacts.findById(tenantId, removeId),
      ]);
      if (!remove || remove.restrictedAt) throw new InvalidMergeError();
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
      await contacts.merge(
        tenantId,
        merged,
        removeId,
        block(tenantId, "merge", { contact: remove }),
      );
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
     * cancelled first. `typedName` must match the client's name. A sealed copy
     * stays blocked until its destruction date (LOPDGDD art. 32).
     */
    async erase(tenantId: string, id: string, typedName: string, actor: Actor) {
      const contact = await found(tenantId, id);
      if (!confirmsErasure(typedName, contact.name))
        throw new ErasureNotConfirmedError();
      const pending = await pendingOf(tenantId, id);
      if (pending > 0) throw new ContactHasPendingBookingsError(pending);
      await eraseAndBlock(contact, "erasure");
      await logBusiness(tenantId, actor, "client_erased");
    },

    /** Erases the clients with no bookings for longer than the business keeps. */
    async applyRetention(tenantId: string, months: number): Promise<number> {
      const inactive = await contacts.listInactive(
        tenantId,
        addMonths(clock.now(), -months),
        500,
      );
      for (const contact of inactive) await eraseAndBlock(contact, "retention");
      if (inactive.length > 0)
        await logBusiness(
          tenantId,
          null,
          "clients_erased_by_retention",
          String(inactive.length),
        );
      return inactive.length;
    },

    /** How many clients the automatic erasure reaches in the next 30 days. */
    async soonErased(tenantId: string, months: number): Promise<number> {
      const inAMonth = new Date(clock.now().getTime() + 30 * 86_400_000);
      const list = await contacts.listInactive(
        tenantId,
        addMonths(inAMonth, -months),
        EXPORT_LIMIT,
      );
      return list.length;
    },

    /** A full export is a bulk copy of personal data: it goes in the log. */
    recordExport: (
      tenantId: string,
      actor: Actor,
      what: "clients" | "business",
    ) =>
      logBusiness(
        tenantId,
        actor,
        what === "clients" ? "clients_exported" : "business_exported",
      ),

    /** Who gave or took away access to the panel. */
    recordTeamChange: (
      tenantId: string,
      actor: Actor,
      action: TeamAction,
      detail: string | null,
    ) => logBusiness(tenantId, actor, action, detail),

    /** What was erased or exported, and by whom. Newest first. */
    businessLog: (tenantId: string, limit = 50) =>
      deps.businessActivity.listByTenant(tenantId, limit),

    /** Deletes business log entries past their three years. */
    purgeBusinessLog: () =>
      deps.businessActivity.deleteBefore(
        addMonths(clock.now(), -12 * BUSINESS_ACTIVITY_YEARS),
      ),

    blockedCount: (tenantId: string) => deps.blocked.count(tenantId),

    /** Final destruction of blocked data, across all businesses. */
    destroyExpiredBlocked: () => deps.blocked.destroyExpired(clock.now()),
  };
}
