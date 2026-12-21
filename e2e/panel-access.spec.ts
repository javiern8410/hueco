import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { expect, test } from "@playwright/test";

// Read from the folder, so a new panel page is covered without touching this.
const appDir = join(process.cwd(), "src", "app");
const routes = readdirSync(join(appDir, "panel"), {
  recursive: true,
  withFileTypes: true,
})
  .filter((entry) => /^(page\.tsx|route\.ts)$/.test(entry.name))
  .map(
    (entry) =>
      `/${relative(appDir, entry.parentPath)
        .split(sep)
        .join("/")
        .replace(/\[\w+\]/g, "00000000-0000-0000-0000-000000000000")}`,
  )
  .concat("/onboarding");

test("no panel page opens without signing in", async ({ request }) => {
  expect(routes.length).toBeGreaterThan(15);
  for (const route of routes) {
    const response = await request.get(route, { maxRedirects: 0 });
    expect(response.status(), route).toBe(307);
    expect(response.headers().location, route).toContain("/entrar?next=");
  }
});

test("a made-up session cookie does not open the panel either", async ({
  context,
  page,
  baseURL,
}) => {
  // The proxy only checks that a cookie exists; each page checks the session.
  test.slow();
  await context.addCookies([
    { name: "better-auth.session_token", value: "fake.fake", url: baseURL },
  ]);
  for (const route of routes) {
    await page.goto(route);
    await expect(page, route).toHaveURL(/\/entrar/);
  }
});
