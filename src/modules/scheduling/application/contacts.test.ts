import { describe, expect, it } from "vitest";
import {
  ContactEmailTakenError,
  ContactNotFoundError,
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
});
