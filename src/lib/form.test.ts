import { describe, expect, it } from "vitest";
import { safeNext } from "./form";

describe("safeNext", () => {
  it("keeps paths on this site", () => {
    expect(safeNext("/panel/citas?dia=2026-12-22#hoy", "/panel")).toBe(
      "/panel/citas?dia=2026-12-22#hoy",
    );
  });

  it.each([
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "/%0A",
    "https://evil.example",
    "evil.example",
    "",
  ])("sends %j to the fallback when it could leave the site", (value) => {
    const result = safeNext(value, "/panel");
    expect(new URL(result, "https://hueco.expancube.es").origin).toBe(
      "https://hueco.expancube.es",
    );
    if (value !== "/%0A") expect(result).toBe("/panel");
  });

  it("uses the fallback without a value", () => {
    expect(safeNext(null, "/panel")).toBe("/panel");
  });
});
