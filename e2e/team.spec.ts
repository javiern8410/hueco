import { expect, test } from "@playwright/test";
import { openBusiness } from "./helpers";

test.use({ actionTimeout: 8000 });

// A salon with two chairs takes two bookings at the same time; a third
// client finds the time gone. The team sees and changes who has each one.
test("a salon with two chairs books twice at one time and not a third", async ({
  page,
  browser,
}) => {
  const id = Date.now().toString(36);
  const slug = `salon-${id}`;
  await openBusiness(
    page,
    { name: "Marta Gil", email: `team-${id}@example.com` },
    { name: "Salón Gil", slug },
  );
  await page.getByRole("link", { name: "Nuevo servicio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Corte");
  await page.getByLabel("Precio total, con impuestos").fill("15 €");
  await page.getByLabel("Antelación mínima (horas)").fill("0");
  await page.getByRole("button", { name: "Crear servicio" }).click();
  await expect(page.getByRole("heading", { name: "Corte" })).toBeVisible();

  // One chair to start with; add Lucía.
  await page.goto("/panel/equipo");
  await expect(page.getByText("Puesto 1")).toBeVisible();
  const add = page.getByRole("region", { name: "Añadir" });
  await add.getByLabel("Nombre", { exact: true }).fill("Lucía");
  await add.getByRole("button", { name: "Añadir" }).click();
  await expect(page.getByText("Lucía añadido.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Editar" })).toHaveCount(2);

  // Two clients book the same time.
  const client = await (await browser.newContext()).newPage();
  await client.goto(`/${slug}/corte`);
  if (await client.getByText("No quedan huecos este mes.").isVisible()) {
    await client.getByRole("link", { name: "Mes siguiente" }).click();
  }
  const slot = client.getByRole("link", { name: /^\d{2}:\d{2}$/ }).first();
  const time = (await slot.textContent())?.trim() ?? "";
  await slot.click();
  // The form opens on the slot's own address.
  await expect(client.getByLabel("Nombre y apellidos")).toBeVisible();
  const slotUrl = client.url();
  const book = async (name: string) => {
    await client.goto(slotUrl);
    await client.getByLabel("Nombre y apellidos").fill(name);
    await client
      .getByLabel("Correo electrónico", { exact: true })
      .fill(`${name.toLowerCase()}-${id}@example.com`);
    await client.getByRole("button", { name: "Confirmar cita" }).click();
  };
  await book("Ana");
  await expect(client.getByText("Reserva confirmada")).toBeVisible();
  await book("Bea");
  await expect(client.getByText("Reserva confirmada")).toBeVisible();
  // A third client no longer finds that time, not even with its address.
  await client.goto(slotUrl);
  await expect(client.getByLabel("Nombre y apellidos")).toHaveCount(0);
  await expect(
    client.getByRole("link", { name: time, exact: true }),
  ).toHaveCount(0);

  // Each booking is in its own chair; both are now taken at that time.
  await page.goto("/panel");
  await page.getByRole("link", { name: "Ver cita" }).first().click();
  await expect(page.getByRole("heading", { name: "Ana" })).toBeVisible();
  await expect(page.getByRole("main").first()).toContainText(`, ${time}–`);
  const chair = page
    .getByRole("definition")
    .filter({ hasText: /Puesto 1|Lucía/ });
  await expect(chair).toBeVisible();
  await expect(
    page.getByText("No hay otro puesto libre a esa hora"),
  ).toBeVisible();
});
