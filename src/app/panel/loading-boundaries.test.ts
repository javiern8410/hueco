import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const panel = join(process.cwd(), "src/app/panel");

/** Every folder under the panel that has a page.tsx. */
function pageFolders(dir = panel): string[] {
  const here = existsSync(join(dir, "page.tsx")) ? [dir] : [];
  return here.concat(
    readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => pageFolders(join(dir, entry.name))),
  );
}

describe("panel loading boundaries", () => {
  // Without its own loading.tsx, opening the page waits for the session
  // check instead of showing the skeleton at once (Next.js flags it in dev).
  it("gives every panel page its own loading.tsx", () => {
    const missing = pageFolders().filter(
      (dir) => !existsSync(join(dir, "loading.tsx")),
    );
    expect(missing).toEqual([]);
  });
});
