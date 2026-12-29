import { describe, expect, it } from "vitest";
import { InvalidEventTypeError } from "../domain/event-type";
import { createInMemoryRepositories } from "../infrastructure/in-memory-repositories";
import { makeEventTypes } from "./event-types";
import type { EventTypeRepository } from "./ports";

const input = (slug: string, title = "Corte") => ({
  title,
  slug,
  description: "",
  price: "20 €",
  durationMinutes: 30,
  locationType: "in_person" as const,
  locationValue: "",
  bufferBeforeMinutes: 0,
  bufferAfterMinutes: 0,
  minNoticeMinutes: 0,
  maxDaysAhead: 60,
  slotIntervalMinutes: "",
  active: true,
});

function setup(wrap = (repo: EventTypeRepository) => repo) {
  const repos = createInMemoryRepositories();
  let n = 0;
  return makeEventTypes({
    eventTypes: wrap(repos.eventTypes),
    clock: { now: () => new Date("2026-12-29T10:00:00Z") },
    ids: { next: () => `e${++n}` },
  });
}

const slugError = (error: unknown) =>
  error instanceof InvalidEventTypeError ? error.fields.slug : undefined;

describe("service addresses", () => {
  it("are unique within a business, on create and on edit", async () => {
    const eventTypes = setup();
    await eventTypes.create("t1", input("corte"));
    const other = await eventTypes.create("t1", input("bano", "Baño"));

    const created = await eventTypes
      .create("t1", input("corte", "Corte largo"))
      .catch(slugError);
    expect(created).toBe("Ya tienes otro servicio con esta dirección");

    const edited = await eventTypes
      .update("t1", other.id, input("corte", "Baño"))
      .catch(slugError);
    expect(edited).toBe("Ya tienes otro servicio con esta dirección");

    // Saving a service with its own address is not a clash.
    await expect(
      eventTypes.update("t1", other.id, input("bano", "Baño y corte")),
    ).resolves.toMatchObject({ slug: "bano" });
  });

  it("can repeat in another business: /a/corte and /b/corte differ", async () => {
    const eventTypes = setup();
    await eventTypes.create("t1", input("corte"));
    await expect(
      eventTypes.create("t2", input("corte")),
    ).resolves.toMatchObject({ tenantId: "t2", slug: "corte" });
  });

  it("cannot take the address of a page of the business", async () => {
    const eventTypes = setup();
    const error = await eventTypes
      .create("t1", input("privacidad"))
      .catch(slugError);
    expect(error).toBe("Esta dirección está reservada");
  });

  it("turns two saves at once into the form error, not a crash", async () => {
    // The other request saved between this one's check and its save.
    let stale = false;
    const eventTypes = setup((repo) => ({
      ...repo,
      slugTaken: async (...args) => {
        if (stale) {
          stale = false;
          return false;
        }
        return repo.slugTaken(...args);
      },
    }));
    await eventTypes.create("t1", input("corte"));
    stale = true;
    const error = await eventTypes
      .create("t1", input("corte", "Corte largo"))
      .catch(slugError);
    expect(error).toBe("Ya tienes otro servicio con esta dirección");
  });
});
