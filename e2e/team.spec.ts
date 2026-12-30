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

// The client picks who attends them; the team sees it in the day by chair,
// and can stop asking.
test("a client picks who attends them and the team can stop asking", async ({
  page,
  browser,
}) => {
  const id = Date.now().toString(36);
  const slug = `pick-${id}`;
  await openBusiness(
    page,
    { name: "Marta Gil", email: `pick-${id}@example.com` },
    { name: "Salón Pick", slug },
  );
  await page.getByRole("link", { name: "Nuevo servicio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Corte");
  await page.getByLabel("Precio total, con impuestos").fill("15 €");
  await page.getByLabel("Antelación mínima (horas)").fill("0");
  await page.getByRole("button", { name: "Crear servicio" }).click();
  await expect(page.getByRole("heading", { name: "Corte" })).toBeVisible();

  // One chair: nobody is asked.
  const client = await (await browser.newContext()).newPage();
  await client.goto(`/${slug}/corte`);
  await expect(
    client.getByRole("heading", { name: "¿Con quién?" }),
  ).toHaveCount(0);

  await page.goto("/panel/equipo");
  const add = page.getByRole("region", { name: "Añadir" });
  await add.getByLabel("Nombre", { exact: true }).fill("Lucía");
  await add.getByRole("button", { name: "Añadir" }).click();
  await expect(page.getByText("Lucía añadido.")).toBeVisible();

  // Two: the client is asked, and picks Lucía.
  await client.goto(`/${slug}/corte`);
  await expect(
    client.getByRole("heading", { name: "¿Con quién?" }),
  ).toBeVisible();
  await client.getByRole("link", { name: "Lucía", exact: true }).click();
  await expect(
    client.getByRole("link", { name: "Lucía", exact: true }),
  ).toHaveAttribute("aria-current", "true");
  await client
    .getByRole("link", { name: /^\d{2}:\d{2}$/ })
    .first()
    .click();
  await expect(client.getByText("Con Lucía")).toBeVisible();
  await client.getByLabel("Nombre y apellidos").fill("Ana");
  await client
    .getByLabel("Correo electrónico", { exact: true })
    .fill(`ana-${id}@example.com`);
  await client.getByRole("button", { name: "Confirmar cita" }).click();
  await expect(client.getByText("Reserva confirmada")).toBeVisible();
  // The booking page may stay mounted, hidden: only what is on screen.
  await expect(
    client.getByRole("article").getByText("Lucía", { exact: true }),
  ).toBeVisible();

  // The team sees it in Lucía's column.
  await page.goto("/panel");
  await page.getByRole("link", { name: "Día por puesto" }).click();
  const booked = client.url().match(/reserva\/([^?]+)/)?.[1] ?? "";
  for (let i = 0; i < 14; i++) {
    const lucia = page.getByRole("region", { name: "Lucía" });
    if (await lucia.getByText("Ana").count()) break;
    await page.getByRole("link", { name: "Día siguiente" }).click();
  }
  await expect(
    page.getByRole("region", { name: "Lucía" }).getByText("Ana"),
  ).toBeVisible();
  expect(booked).not.toBe("");

  // Stop asking: the question goes and names are no longer said.
  await page.goto("/panel/equipo");
  await page.getByLabel("Tus clientes eligen con quién").uncheck();
  await page
    .getByRole("region", { name: "En tu página de reservas" })
    .getByRole("button", { name: "Guardar" })
    .click();
  await expect(page.getByText("Guardado.")).toBeVisible();
  await client.goto(`/${slug}/corte`);
  await expect(
    client.getByRole("heading", { name: "¿Con quién?" }),
  ).toHaveCount(0);
});
