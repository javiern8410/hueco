// Every page the app serves at /{x} or /{negocio}/{x} must be a reserved
// address, or a business or a service could take its URL.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { RESERVED_EVENT_SLUGS } from "@/modules/scheduling";
import { RESERVED_SLUGS } from "@/modules/tenancy";

vi.mock("server-only", () => ({}));

const appDir = join(process.cwd(), "src", "app");

/** Folders that become a URL segment, looking inside (groups). */
function segments(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      if (entry.name.startsWith("(")) return segments(join(dir, entry.name));
      if (entry.name.startsWith("[") || entry.name.startsWith("_")) return [];
      return [entry.name];
    });
}

describe("reserved addresses", () => {
  it("cover every top-level page, so no business takes its URL", () => {
    const free = segments(appDir).filter((name) => !RESERVED_SLUGS.has(name));
    expect(free).toEqual([]);
  });

  it("cover every page under /{negocio}, so no service takes its URL", () => {
    const free = segments(join(appDir, "[tenant]")).filter(
      (name) => !RESERVED_EVENT_SLUGS.has(name),
    );
    expect(free).toEqual([]);
  });
});
