import { describe, expect, it } from "vitest";
import { formatWhen } from "../domain/activity";
import type { Booking } from "../domain/booking";
import {
  ContactEmailTakenError,
  ContactHasPendingBookingsError,
  ContactNotFoundError,
  ERASED_NAME,
  ErasureNotConfirmedError,
  InvalidMergeError,
} from "../domain/contact";
import { createInMemoryRepositories } from "../infrastructure/in-memory-repositories";
import { makeContacts } from "./contacts";

function setup() {
  const repos = createInMemoryRepositories();
  let n = 0;
  const contacts = makeContacts({
    ...repos,
    clock: { now: () => new Date("2026-12-19T12:00:00Z") },
    ids: { next: () => `c-${++n}` },
  });
  return { repos, contacts };
}

const details = (overrides = {}) => ({
  name: "Carmen",
  email: null,
  phone: "611223344",
  tags: ["VIP"],
  ...overrides,
});

describe("contacts (CRM)", () => {
  it("adds a client by hand with notes", async () => {
    const { contacts } = setup();
    const id = await contacts.create(
      "t1",
      details(),
      "  Llama por las tardes ",
    );
    const { contact } = await contacts.get("t1", id);
    expect(contact).toMatchObject({
      name: "Carmen",
      email: null,
      tags: ["VIP"],
      notes: "Llama por las tardes",
    });
  });

  it("refuses an email another client of the business already has", async () => {
    const { contacts } = setup();
    const ana = await contacts.create(
      "t1",
      details({ name: "Ana", email: "ana@example.com" }),
    );
    const error = await contacts
      .create("t1", details({ email: "ana@example.com" }))
      .catch((e) => e);
    expect(error).toBeInstanceOf(ContactEmailTakenError);
    expect(error.existingId).toBe(ana);
    // Another business may have the same client.
    await expect(
      contacts.create("t2", details({ email: "ana@example.com" })),
    ).resolves.toBeTruthy();
  });

  it("edits a client, keeping its own email", async () => {
    const { contacts } = setup();
    const id = await contacts.create(
      "t1",
      details({ email: "carmen@example.com" }),
    );
    await contacts.update(
      "t1",
      id,
      details({ name: "Carmen Ruiz", email: "carmen@example.com", tags: [] }),
    );
    const { contact } = await contacts.get("t1", id);
    expect(contact.name).toBe("Carmen Ruiz");
    expect(contact.tags).toEqual([]);
  });

  it("does not edit clients of another business", async () => {
    const { contacts } = setup();
    const id = await contacts.create("t1", details());
    await expect(contacts.update("t2", id, details())).rejects.toThrow(
      ContactNotFoundError,
    );
  });

  it("filters by tag and lists the tags in use", async () => {
    const { contacts } = setup();
    await contacts.create("t1", details({ name: "Carmen", tags: ["Bono 10"] }));
    await contacts.create("t1", details({ name: "Luis", tags: ["VIP"] }));
    const vip = await contacts.list("t1", { tag: "vip" });
    expect(vip.map((c) => c.name)).toEqual(["Luis"]);
    expect(await contacts.tags("t1")).toEqual([
      { tag: "Bono 10", count: 1 },
      { tag: "VIP", count: 1 },
    ]);
    expect(await contacts.exportAll("t1")).toHaveLength(2);
  });

  const javi = { userId: "u1", name: "Javi" };
  const bookingOf = (contactId: string, startsAt: string): Booking => ({
    id: `b-${startsAt}`,
    tenantId: "t1",
    eventTypeId: "e1",
    contactId,
    startsAt: new Date(startsAt),
    endsAt: new Date(new Date(startsAt).getTime() + 3_600_000),
    status: "confirmed",
    source: "panel",
    attendee: { name: "Carmen", email: null, phone: "611223344" },
    notes: "Vengo con mi hija",
    internalNote: "Lumbalgia",
    attendeeTimeZone: "Europe/Madrid",
    manageToken: "tok",
    cancelledAt: null,
    cancelReason: null,
    createdAt: new Date("2026-12-01T10:00:00Z"),
  });

  it("logs who changed what on the card, without the values", async () => {
    const { contacts } = setup();
    const id = await contacts.create("t1", details(), null, javi);
    await contacts.update("t1", id, details({ name: "Carmen Ruiz" }), javi);
    await contacts.update("t1", id, details({ name: "Carmen Ruiz" }), javi);
    await contacts.updateNotes("t1", id, "Prefiere tardes", null);
    const { activity } = await contacts.get("t1", id);
    expect(activity.map((e) => [e.action, e.detail, e.actor?.name])).toEqual(
      expect.arrayContaining([
        ["contact_created", "Añadida en el panel", "Javi"],
        ["contact_updated", "nombre", "Javi"],
        ["notes_updated", null, undefined],
      ]),
    );
    // A save without changes is not logged.
    expect(activity).toHaveLength(3);
    expect(JSON.stringify(activity)).not.toContain("Prefiere tardes");
  });

  it("records consent given to the team and its withdrawal", async () => {
    const { contacts } = setup();
    const id = await contacts.create("t1", details());
    expect((await contacts.get("t1", id)).contact.marketingConsent.given).toBe(
      false,
    );
    await contacts.setConsent("t1", id, true, javi);
    const given = (await contacts.get("t1", id)).contact.marketingConsent;
    expect(given).toEqual({
      given: true,
      at: new Date("2026-12-19T12:00:00Z"),
      source: "panel",
    });
    await contacts.setConsent("t1", id, true, javi);
    await contacts.setConsent("t1", id, false, javi);
    const { contact, activity } = await contacts.get("t1", id);
    expect(contact.marketingConsent.given).toBe(false);
    expect(activity.map((e) => e.action)).toEqual(
      expect.arrayContaining(["consent_given", "consent_withdrawn"]),
    );
    // Created, given, withdrawn: the repeated "yes" is not logged.
    expect(activity).toHaveLength(3);
  });

  it("finds likely duplicates and merges them, moving the bookings", async () => {
    const { contacts, repos } = setup();
    const withMail = await contacts.create(
      "t1",
      details({ email: "carmen@example.com", phone: null, tags: ["VIP"] }),
      "Alergia al látex",
    );
    const phoneOnly = await contacts.create(
      "t1",
      details({ name: "carmen", phone: "+34 611 22 33 44", tags: ["Bono 10"] }),
      "Viene los martes",
    );
    const other = await contacts.create(
      "t1",
      details({ name: "Luis", phone: "699000000" }),
    );
    await repos.bookings.create(bookingOf(phoneOnly, "2026-12-10T09:00:00Z"));

    const dupes = await contacts.duplicatesOf("t1", withMail);
    expect(dupes.map((c) => c.id)).toEqual([phoneOnly]);

    await expect(contacts.merge("t1", withMail, withMail)).rejects.toThrow(
      InvalidMergeError,
    );
    await expect(contacts.merge("t2", withMail, phoneOnly)).rejects.toThrow(
      ContactNotFoundError,
    );

    const merged = await contacts.merge("t1", withMail, phoneOnly, javi);
    expect(merged).toMatchObject({
      id: withMail,
      email: "carmen@example.com",
      phone: "+34 611 22 33 44",
      tags: ["VIP", "Bono 10"],
      notes: "Alergia al látex\n\nViene los martes",
    });
    const { bookings, activity } = await contacts.get("t1", withMail);
    expect(bookings).toHaveLength(1);
    expect(activity.find((e) => e.action === "contact_merged")).toMatchObject({
      action: "contact_merged",
      detail: "Con la ficha «carmen»",
    });
    await expect(contacts.get("t1", phoneOnly)).rejects.toThrow(
      ContactNotFoundError,
    );
    expect((await contacts.get("t1", other)).bookings).toEqual([]);
  });

  it("erases a client only when confirmed and with no pending bookings", async () => {
    const { contacts, repos } = setup();
    const id = await contacts.create("t1", details(), "Lumbalgia crónica");
    const past = bookingOf(id, "2026-12-01T09:00:00Z");
    const upcoming = bookingOf(id, "2026-12-22T09:00:00Z");
    await repos.bookings.create(past);
    await repos.bookings.create(upcoming);

    await expect(contacts.erase("t1", id, "Luis")).rejects.toThrow(
      ErasureNotConfirmedError,
    );
    const blocked = await contacts.erase("t1", id, " carmen ").catch((e) => e);
    expect(blocked).toBeInstanceOf(ContactHasPendingBookingsError);
    expect(blocked.pending).toBe(1);
    expect(await contacts.pendingBookings("t1", id)).toBe(1);

    await repos.bookings.update({ ...upcoming, status: "cancelled" });
    await expect(contacts.erase("t2", id, "Carmen")).rejects.toThrow(
      ContactNotFoundError,
    );
    await contacts.erase("t1", id, "Carmen");
    await expect(contacts.get("t1", id)).rejects.toThrow(ContactNotFoundError);
    const kept = await repos.bookings.findById(past.id);
    expect(kept).toMatchObject({
      contactId: null,
      attendee: { name: ERASED_NAME, email: null, phone: null },
      notes: null,
      internalNote: null,
    });
    expect(formatWhen(past.startsAt, "Europe/Madrid")).toMatch(/1 dic/);
  });
});
