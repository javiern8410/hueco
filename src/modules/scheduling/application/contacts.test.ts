import { describe, expect, it, vi } from "vitest";
import { formatWhen } from "../domain/activity";
import type { Booking } from "../domain/booking";
import { ConsentLinkError } from "../domain/consent";
import {
  ContactEmailTakenError,
  ContactHasPendingBookingsError,
  ContactNotFoundError,
  ContactRestrictedError,
  ERASED_NAME,
  ErasureNotConfirmedError,
  InvalidMergeError,
} from "../domain/contact";
import { firstResource } from "../domain/resource";
import { createInMemoryRepositories } from "../infrastructure/in-memory-repositories";
import { makeConsent } from "./consent";
import { makeContacts } from "./contacts";
import type { BookingNotifier, TenantContext } from "./ports";

const staff = { userId: "u1", name: "Lucía" };

function setup() {
  const repos = createInMemoryRepositories();
  // The business's resource, as the app creates it on first use.
  void repos.resources.create(firstResource("t1", new Date()));
  let n = 0;
  const clock = { current: new Date("2026-12-19T12:00:00Z") };
  const contacts = makeContacts({
    ...repos,
    sealer: { seal: (plain) => `sealed:${plain}` },
    clock: { now: () => clock.current },
    ids: { next: () => `c-${++n}` },
  });
  const consentRequested = vi.fn<BookingNotifier["consentRequested"]>(
    async () => {},
  );
  const consent = makeConsent({
    ...repos,
    notifier: { consentRequested } as unknown as BookingNotifier,
    clock: { now: () => clock.current },
    ids: { next: () => `c-${++n}` },
    tokens: { next: () => `t-${++n}` },
  });
  return { repos, contacts, consent, clock, consentRequested };
}

const tenant: TenantContext = {
  id: "t1",
  name: "Fisio Turia",
  slug: "fisio-turia",
  timeZone: "Europe/Madrid",
  notifyEmail: null,
  panelMaxDaysAhead: 90,
};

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
    resourceId: "t1",
    resourceRequested: false,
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

  it("asks for consent by email and only counts the client's own answer", async () => {
    const { contacts, consent, repos, clock, consentRequested } = setup();
    const id = await contacts.create("t1", details({ email: "c@example.com" }));
    const given = async () =>
      (await contacts.get("t1", id)).contact.marketingConsent.given;

    await consent.requestByTeam({ ...tenant, actor: javi }, id);
    expect(await given()).toBe(false);
    const { token } = consentRequested.mock.calls[0][0];
    // Not twice within a month.
    await expect(consent.requestByTeam(tenant, id)).rejects.toMatchObject({
      reason: "asked_recently",
    });

    const link = await consent.forLink(token);
    expect(link).toMatchObject({ given: false, canConfirm: true });
    expect(link.text).toContain("Fisio Turia");
    await consent.confirmByLink(token);
    expect(await given()).toBe(true);

    await consent.withdrawByLink(token);
    expect(await given()).toBe(false);
    // The old link cannot bring it back.
    await expect(consent.confirmByLink(token)).rejects.toMatchObject({
      reason: "expired",
    });
    const proof = await repos.consents.listByContact("t1", id);
    expect(proof.map((e) => [e.kind, e.source])).toEqual([
      ["withdrawn", "email"],
      ["confirmed", "email"],
      ["requested", "panel"],
    ]);
    expect(proof[1].text).toBe(link.text);

    // An unanswered request expires after a week.
    clock.current = new Date("2027-02-01T12:00:00Z");
    await consent.requestByTeam(tenant, id);
    const second = consentRequested.mock.calls[1][0].token;
    clock.current = new Date("2027-02-09T12:00:00Z");
    expect((await consent.forLink(second)).canConfirm).toBe(false);
    await expect(consent.confirmByLink(second)).rejects.toBeInstanceOf(
      ConsentLinkError,
    );
    await expect(consent.forLink("nope")).rejects.toBeInstanceOf(
      ConsentLinkError,
    );
  });

  it("needs an email to ask, and a new address loses the old permission", async () => {
    const { contacts, consent, consentRequested } = setup();
    const phoneOnly = await contacts.create("t1", details());
    await expect(
      consent.requestByTeam(tenant, phoneOnly),
    ).rejects.toMatchObject({ reason: "no_email" });
    const id = await contacts.create("t1", details({ email: "a@example.com" }));
    await consent.requestByTeam(tenant, id);
    const { token } = consentRequested.mock.calls[0][0];
    await consent.confirmByLink(token);
    await contacts.update("t1", id, details({ email: "b@example.com" }), javi);
    const card = await contacts.get("t1", id);
    expect(card.contact.marketingConsent.given).toBe(false);
    expect(card.consent[0]).toMatchObject({
      kind: "withdrawn",
      email: "a@example.com",
    });
    await expect(consent.forLink(token)).rejects.toMatchObject({
      reason: "not_found",
    });
  });

  it("blocks what is corrected, merged or erased, and destroys it after three years", async () => {
    const { contacts, repos, clock } = setup();
    const id = await contacts.create(
      "t1",
      details({ phone: null, email: "a@example.com" }),
      "Prefiere tardes",
    );
    // Filling a gap corrects nothing.
    await contacts.update("t1", id, details({ email: "a@example.com" }));
    expect(repos.blockedRows).toHaveLength(0);
    await contacts.update(
      "t1",
      id,
      details({ email: "a@example.com", name: "Carmen Ruiz" }),
    );
    expect(repos.blockedRows[0]).toMatchObject({ reason: "rectification" });
    expect(JSON.parse(repos.blockedRows[0].payload.slice(7))).toEqual({
      contact: { id, name: "Carmen" },
    });
    await repos.bookings.create(bookingOf(id, "2026-12-01T09:00:00Z"));
    await contacts.erase("t1", id, "Carmen Ruiz", staff);
    const [, erased] = repos.blockedRows;
    expect(erased.destroyAt).toEqual(new Date("2029-12-19T12:00:00Z"));
    expect(erased.payload).toContain("Prefiere tardes");
    expect(erased.payload).toContain("Lumbalgia");
    expect(erased.payload).not.toContain("tok");

    expect(await contacts.destroyExpiredBlocked()).toBe(0);
    clock.current = new Date("2029-12-19T12:00:00Z");
    expect(await contacts.destroyExpiredBlocked()).toBe(2);
    expect(await contacts.blockedCount("t1")).toBe(0);
  });

  it("erases clients with no bookings for longer than the business keeps", async () => {
    const { contacts, repos, clock } = setup();
    const quiet = await contacts.create("t1", details({ name: "Quieta" }));
    const active = await contacts.create("t1", details({ name: "Activa" }));
    const foreign = await contacts.create("t2", details());
    await repos.bookings.create(bookingOf(active, "2027-06-01T09:00:00Z"));
    clock.current = new Date("2027-12-18T12:00:00Z");
    expect(await contacts.applyRetention("t1", 12)).toBe(0);
    clock.current = new Date("2027-12-20T12:00:00Z");
    expect(await contacts.applyRetention("t1", 12)).toBe(1);
    await expect(contacts.get("t1", quiet)).rejects.toThrow(
      ContactNotFoundError,
    );
    expect(await contacts.get("t1", active)).toBeTruthy();
    expect(await contacts.get("t2", foreign)).toBeTruthy();
    expect(repos.blockedRows[0].reason).toBe("retention");
  });

  it("logs erasures and exports for the business, without the client's data", async () => {
    const { contacts, repos, clock } = setup();
    const id = await contacts.create(
      "t1",
      details({ name: "Carmen", email: "carmen@example.com" }),
    );
    await contacts.create("t1", details({ name: "Quieta" }));
    await contacts.erase("t1", id, "Carmen", staff);
    clock.current = new Date(clock.current.getTime() + 60_000);
    await contacts.recordExport("t1", staff, "business");
    clock.current = new Date("2030-01-01T12:00:00Z");
    expect(await contacts.applyRetention("t1", 12)).toBe(1);
    expect(await contacts.applyRetention("t1", 12)).toBe(0);

    const log = await contacts.businessLog("t1");
    expect(log.map((e) => e.action)).toEqual([
      "clients_erased_by_retention",
      "business_exported",
      "client_erased",
    ]);
    expect(log[0]).toMatchObject({ actor: null, detail: "1" });
    expect(log[2].actor).toEqual(staff);
    expect(JSON.stringify(log)).not.toMatch(/Carmen|carmen@|Quieta/);
    expect(await contacts.businessLog("t2")).toEqual([]);
    expect(await repos.businessActivity.listByTenant("t1", 10)).toHaveLength(3);

    clock.current = new Date("2033-01-01T12:00:00Z");
    expect(await contacts.purgeBusinessLog()).toBe(2);
    expect(await contacts.businessLog("t1")).toHaveLength(1);
  });

  it("keeps but does not use a card whose use is limited", async () => {
    const { contacts, consent, clock } = setup();
    const id = await contacts.create("t1", details({ email: "a@example.com" }));
    await contacts.setRestricted("t1", id, true, javi);
    for (const use of [
      contacts.update("t1", id, details({ name: "Otra" })),
      contacts.updateNotes("t1", id, "Nota"),
      consent.requestByTeam(tenant, id),
    ])
      await expect(use).rejects.toBeInstanceOf(ContactRestrictedError);
    clock.current = new Date("2031-01-01T12:00:00Z");
    expect(await contacts.applyRetention("t1", 12)).toBe(0);
    await contacts.setRestricted("t1", id, false, javi);
    expect(await contacts.soonErased("t1", 12)).toBe(1);
    expect(await contacts.applyRetention("t1", 12)).toBe(1);
  });

  it("blocks notes only when something in them is lost", async () => {
    const { contacts, repos } = setup();
    const id = await contacts.create("t1", details(), "Prefiere tardes");
    await contacts.updateNotes("t1", id, "Prefiere tardes. Paga en efectivo.");
    expect(repos.blockedRows).toHaveLength(0);
    await contacts.updateNotes("t1", id, "");
    expect(repos.blockedRows[0].payload).toContain("Paga en efectivo");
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

    await expect(contacts.erase("t1", id, "Luis", staff)).rejects.toThrow(
      ErasureNotConfirmedError,
    );
    const blocked = await contacts
      .erase("t1", id, " carmen ", staff)
      .catch((e) => e);
    expect(blocked).toBeInstanceOf(ContactHasPendingBookingsError);
    expect(blocked.pending).toBe(1);
    expect(await contacts.pendingBookings("t1", id)).toBe(1);

    await repos.bookings.update({ ...upcoming, status: "cancelled" });
    await expect(contacts.erase("t2", id, "Carmen", staff)).rejects.toThrow(
      ContactNotFoundError,
    );
    await contacts.erase("t1", id, "Carmen", staff);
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
