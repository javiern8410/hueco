import { expect, test } from "@playwright/test";

const theme = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.dataset.theme);

test.describe("dark mode", () => {
  test.use({ colorScheme: "dark" });

  test("follows the system until the visitor chooses", async ({ page }) => {
    await page.goto("/");
    expect(await theme(page)).toBe("dark");
    const toggle = page.getByRole("switch", { name: "Modo oscuro" });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(
      await page.evaluate(() => localStorage.getItem("guardahora-theme")),
    ).toBeNull();
  });
});

test("the switch changes the mode and remembers it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  expect(await theme(page)).toBe("light");

  const toggle = page.getByRole("switch", { name: "Modo oscuro" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  expect(await theme(page)).toBe("dark");

  // Applied before paint on the next page, also on the sign-in page.
  await page.goto("/entrar");
  expect(await theme(page)).toBe("dark");
  await page.getByRole("switch", { name: "Modo oscuro" }).click();
  expect(await theme(page)).toBe("light");
  expect(
    await page.evaluate(() => localStorage.getItem("guardahora-theme")),
  ).toBe("light");
});
