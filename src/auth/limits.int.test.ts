import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { deleteExpired, withinLimit } = await import("./limits");

// Needs DATABASE_URL and migrations applied (pnpm test:int).
describe("withinLimit", () => {
  it("keeps counting across midnight", async () => {
    const who = crypto.randomUUID();
    const rule = { max: 5, minutes: 60 };
    const before = new Date("2026-12-21T23:50:00Z");
    const after = new Date("2026-12-22T00:05:00Z");
    for (let i = 0; i < 3; i++)
      expect(await withinLimit("test", who, rule, before)).toBe(true);
    expect(await withinLimit("test", who, rule, after)).toBe(true);
    expect(await withinLimit("test", who, rule, after)).toBe(true);
    expect(await withinLimit("test", who, rule, after)).toBe(false);
  });

  it("is not reset by the daily clean-up", async () => {
    const who = crypto.randomUUID();
    const rule = { max: 2, minutes: 60 };
    expect(await withinLimit("test", who, rule)).toBe(true);
    expect(await withinLimit("test", who, rule)).toBe(true);
    await deleteExpired();
    expect(await withinLimit("test", who, rule)).toBe(false);
  });
});
