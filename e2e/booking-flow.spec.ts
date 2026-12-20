import { expect, test } from "@playwright/test";

test.use({ actionTimeout: 8000 });

// Full happy path against a running app with a migrated database:
// sign up -> create business -> service -> branding -> public booking -> CRM -> cancel.
test("a business signs up and a client books and cancels an appointment", async ({
  page,
  browser,
}) => {
  const id = Date.now().toString(36);
  const email = `owner-${id}@example.com`;
  const slug = `clinica-${id}`;

  await page.goto("/registro");
  await page.getByLabel("Tu nombre").fill("Ana Pérez");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill("una-clave-larga-123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();

  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel("Nombre del negocio").fill("Clínica Sol");
  await page.getByLabel("Dirección de tu página de reservas").fill(slug);
  await page.getByRole("button", { name: "Crear mi agenda" }).click();

  await expect(page).toHaveURL(/\/panel\/servicios/);
  await expect(page.getByText("Tu agenda está creada.")).toBeVisible();
  await page.getByRole("link", { name: "Nuevo servicio" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Primera visita");
  await page.getByLabel("Antelación mínima (horas)").fill("0");
  await page.getByRole("button", { name: "Crear servicio" }).click();
  await expect(
    page.getByRole("heading", { name: "Primera visita" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Marca y ajustes" }).click();
  await page.getByLabel("Color de marca").fill("#0F766E");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();

  // A client in the Canary Islands (one hour behind) books on the public page;
  // the page switches to their time zone.
  const client = await (
    await browser.newContext({ timezoneId: "Atlantic/Canary" })
  ).newPage();
  await client.goto(`/${slug}`);
  await expect(
    client.getByRole("heading", { name: "Clínica Sol" }),
  ).toBeVisible();
  await client.getByRole("link", { name: /Primera visita/ }).click();
  await expect(client).toHaveURL(/tz=Atlantic%2FCanary/);
  // If this month has no slots left, move to the next one.
  if (await client.getByText("No quedan huecos este mes.").isVisible()) {
    await client.getByRole("link", { name: "Mes siguiente" }).click();
  }
  const firstSlot = client.getByRole("link", { name: /^\d{2}:\d{2}$/ }).first();
  const time = (await firstSlot.textContent())?.trim();
  await firstSlot.click();
  await client.getByLabel("Nombre y apellidos").fill("Luis García");
  await client.getByLabel("Correo electrónico").fill(`luis-${id}@example.com`);
  await client.getByLabel("Teléfono (opcional)").fill("600 000 000");
  await client.getByRole("button", { name: "Confirmar cita" }).click();

  await expect(client.getByText("Reserva confirmada")).toBeVisible();
  await expect(
    client.getByText(`de ${time} a`, { exact: false }),
  ).toBeVisible();
  const manageUrl = client.url();

  // "Add to calendar" downloads an .ics file.
  const ics = await client.request.get(manageUrl.replace(/\?/, "/ics?"));
  expect(ics.headers()["content-type"]).toContain("text/calendar");

  // The business sees the booking and the new contact.
  await page.getByRole("link", { name: "Citas" }).click();
  await expect(page.getByRole("link", { name: "Luis García" })).toBeVisible();
  await page.getByRole("link", { name: "Clientes" }).click();
  await page
    .getByRole("table")
    .getByRole("link", { name: "Luis García" })
    .click();
  await page.getByLabel("Notas internas").fill("Prefiere tardes");
  await page.getByRole("button", { name: "Guardar notas" }).click();
  await expect(page.getByText("Notas guardadas.")).toBeVisible();

  // The client cancels from the manage link.
  await client.goto(manageUrl);
  await client.getByText("No puedo ir: cancelar la cita").click();
  await client.getByLabel("Motivo (opcional)").fill("Me surge un viaje");
  await client.getByRole("button", { name: "Cancelar la cita" }).click();
  await expect(
    client.getByRole("link", { name: "Reservar otra cita" }),
  ).toBeVisible();

  await page.goto("/panel?ver=cancelled");
  await expect(page.getByText("Motivo: Me surge un viaje")).toBeVisible();
});

test("unknown business pages show not found and the panel needs login", async ({
  page,
}) => {
  // The status is 200 because the page streams; the not-found UI is what counts.
  await page.goto("/no-existe-este-negocio-123");
  await expect(
    page.getByRole("heading", { name: "No encontramos esta página" }),
  ).toBeVisible();
  await page.goto("/panel");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fpanel/);
});

test("a business adds a client by hand, tags them and exports the list", async ({
  page,
}) => {
  // The previous page can stay mounted (hidden), so match visible fields only.
  const field = (p: typeof page, label: string) =>
    p.getByLabel(label, { exact: true }).filter({ visible: true });
  const id = Date.now().toString(36);
  await page.goto("/registro");
  await field(page, "Tu nombre").fill("Rosa Martín");
  await field(page, "Correo electrónico").fill(`crm-${id}@example.com`);
  await field(page, "Contraseña").fill("una-clave-larga-123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await field(page, "Nombre del negocio").fill("Peluquería Rosa");
  await page
    .getByLabel("Dirección de tu página de reservas")
    .fill(`rosa-${id}`);
  await page.getByRole("button", { name: "Crear mi agenda" }).click();
  await expect(page).toHaveURL(/\/panel\/servicios/);

  // A client who phoned: no email, only a phone.
  await page.getByRole("link", { name: "Clientes" }).click();
  await page.getByRole("link", { name: "Nuevo cliente" }).click();
  await field(page, "Nombre y apellidos").fill("Carmen Ruiz");
  await page.getByRole("button", { name: "Crear cliente" }).click();
  await expect(
    page.getByText("Escribe al menos el correo o el teléfono"),
  ).toBeVisible();
  await field(page, "Teléfono").fill("611 22 33 44");
  await field(page, "Etiquetas").fill("Bono 10, VIP");
  await page.getByRole("button", { name: "Crear cliente" }).click();
  await expect(
    page.getByRole("heading", { name: "Carmen Ruiz" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Bono 10" })).toBeVisible();

  // Edit: add an email.
  await page.getByRole("link", { name: "Editar datos" }).click();
  await field(page, "Correo electrónico").fill("carmen@example.com");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Datos guardados.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "carmen@example.com" }),
  ).toBeVisible();

  // A second client cannot take the same email.
  await page.goto("/panel/clientes/nuevo");
  await field(page, "Nombre y apellidos").fill("Otra Carmen");
  await field(page, "Correo electrónico").fill("Carmen@example.com");
  await page.getByRole("button", { name: "Crear cliente" }).click();
  await expect(
    page.getByText("Ya tienes un cliente con ese correo."),
  ).toBeVisible();
  await field(page, "Correo electrónico").fill("");
  await field(page, "Teléfono").fill("622 00 00 00");
  await page.getByRole("button", { name: "Crear cliente" }).click();
  await expect(
    page.getByRole("heading", { name: "Otra Carmen" }),
  ).toBeVisible();

  // Filter by tag and search by phone.
  await page.goto("/panel/clientes");
  await page
    .getByRole("navigation", { name: "Filtrar por etiqueta" })
    .getByRole("link", { name: /VIP/ })
    .click();
  await expect(page).toHaveURL(/etiqueta=VIP/);
  const table = page.getByRole("table");
  await expect(table.getByRole("link", { name: "Carmen Ruiz" })).toBeVisible();
  await expect(table.getByRole("link", { name: "Otra Carmen" })).toHaveCount(0);
  await page.goto("/panel/clientes?q=622");
  await expect(
    page.getByRole("table").getByRole("link", { name: "Otra Carmen" }),
  ).toBeVisible();

  // CSV export for Excel.
  const csv = await page.request.get("/panel/clientes/exportar");
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const text = await csv.text();
  expect(text).toContain("Nombre;Correo;Teléfono");
  expect(text).toContain(
    "Carmen Ruiz;carmen@example.com;611 22 33 44;Bono 10, VIP",
  );
});

test("the team books a client who phoned, moves the booking and notes it", async ({
  page,
}) => {
  const field = (p: typeof page, label: string) =>
    p.getByLabel(label, { exact: true }).filter({ visible: true });
  const id = Date.now().toString(36);
  await page.goto("/registro");
  await field(page, "Tu nombre").fill("Marta Gil");
  await field(page, "Correo electrónico").fill(`citas-${id}@example.com`);
  await field(page, "Contraseña").fill("una-clave-larga-123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await field(page, "Nombre del negocio").fill("Fisio Marta");
  await page
    .getByLabel("Dirección de tu página de reservas")
    .fill(`marta-${id}`);
  await page.getByRole("button", { name: "Crear mi agenda" }).click();
  await expect(page).toHaveURL(/\/panel\/servicios/);
  await page.getByRole("link", { name: "Nuevo servicio" }).click();
  await field(page, "Nombre").fill("Sesión");
  await page.getByRole("button", { name: "Crear servicio" }).click();
  await expect(page.getByRole("heading", { name: "Sesión" })).toBeVisible();

  // A weekday a week from now: open with the default hours.
  const day = new Date(Date.now() + 7 * 86_400_000);
  while ([0, 6].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + 1);
  const date = day.toISOString().slice(0, 10);

  // A new client who phoned, booked from the bookings page.
  await page.goto("/panel");
  await page.getByRole("link", { name: "Nueva cita" }).click();
  await expect(page.getByRole("heading", { name: "Nueva cita" })).toBeVisible();
  await field(page, "Día").fill(date);
  await page.getByRole("button", { name: "Ver horas libres" }).click();
  await expect(page).toHaveURL(new RegExp(`fecha=${date}`), {
    // The first visit compiles the page in dev.
    timeout: 20_000,
  });
  const slots = page
    .getByRole("radiogroup", { name: "Hora" })
    .filter({ visible: true })
    .getByRole("radio");
  await slots.first().check({ force: true });
  await field(page, "Nombre y apellidos").fill("Pedro Sanz");
  await field(page, "Teléfono").fill("633 44 55 66");
  await field(page, "Nota interna (opcional)").fill("Llamó por la mañana");
  // No email: the confirmation cannot be sent.
  await page.getByRole("button", { name: "Crear cita" }).click();
  await expect(page.getByText("Cita creada.")).toBeVisible();
  await expect(page.getByText("Creada desde el panel")).toBeVisible();
  await expect(field(page, "Nota interna")).toHaveValue("Llamó por la mañana");

  // Move it to another free time of the same day.
  await page.getByRole("link", { name: "Cambiar hora" }).click();
  await expect(
    page.getByRole("heading", { name: "Cambiar hora" }),
  ).toBeVisible();
  await page
    .getByRole("radiogroup", { name: "Hora" })
    .filter({ visible: true })
    .getByRole("radio")
    .nth(2)
    .check({ force: true });
  await page.getByRole("button", { name: "Cambiar a esta hora" }).click();
  await expect(page.getByText("Hora cambiada.")).toBeVisible();

  // The team's note, saved and shown on the client's card.
  await field(page, "Nota interna").fill("Revisar rodilla izquierda");
  await page.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.getByText("Nota guardada.")).toBeVisible();
  await page.getByRole("link", { name: "Ver ficha del cliente" }).click();
  await expect(page.getByRole("heading", { name: "Pedro Sanz" })).toBeVisible();
  await expect(page.getByText("Revisar rodilla izquierda")).toBeVisible();

  // From the card, a second booking for the same client.
  await page.getByRole("link", { name: "Nueva cita" }).click();
  await expect(page.getByText("Pedro Sanz").first()).toBeVisible();
  await field(page, "Día").fill(date);
  await page.getByRole("button", { name: "Ver horas libres" }).click();
  await expect(page).toHaveURL(/cliente=/, {
    // The first visit compiles the page in dev.
    timeout: 20_000,
  });
  await page
    .getByRole("radiogroup", { name: "Hora" })
    .filter({ visible: true })
    .getByRole("radio")
    .last()
    .check({ force: true });
  await page.getByRole("button", { name: "Crear cita" }).click();
  await expect(page.getByText("Cita creada.")).toBeVisible();
  await page.getByRole("link", { name: "Ver ficha del cliente" }).click();
  const upcoming = page
    .getByRole("region", { name: "Resumen" })
    .filter({ visible: true })
    .locator(".card", { hasText: "Próximas" });
  await expect(upcoming).toContainText("2");
});

test("the team records consent, merges a duplicate card and erases a client", async ({
  page,
}) => {
  const field = (label: string) =>
    page.getByLabel(label, { exact: true }).filter({ visible: true });
  const visible = (text: string | RegExp) =>
    page.getByText(text).filter({ visible: true });
  const id = Date.now().toString(36);
  await page.goto("/registro");
  await field("Tu nombre").fill("Pilar Gómez");
  await field("Correo electrónico").fill(`privacy-${id}@example.com`);
  await field("Contraseña").fill("una-clave-larga-123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await field("Nombre del negocio").fill("Estética Pilar");
  await page
    .getByLabel("Dirección de tu página de reservas")
    .fill(`pilar-${id}`);
  await page.getByRole("button", { name: "Crear mi agenda" }).click();
  await expect(page).toHaveURL(/\/panel\/servicios/);

  const addClient = async (name: string, email: string, phone: string) => {
    await page.goto("/panel/clientes/nuevo");
    await field("Nombre y apellidos").fill(name);
    await field("Correo electrónico").fill(email);
    await field("Teléfono").fill(phone);
    await page.getByRole("button", { name: "Crear cliente" }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
  };
  await addClient("Nuria Vidal", "", "633 44 55 66");
  await addClient("Nuria Vidal Soler", "nuria@example.com", "+34 633 445 566");

  // Consent, told to the team.
  await page.getByRole("button", { name: "Registrar que acepta" }).click();
  await expect(visible("registrado por tu equipo")).toBeVisible();
  await expect(visible("Acepta comunicaciones comerciales")).toBeVisible();

  // The same phone on another card: offered for merging.
  await expect(
    visible("Puede que esta persona tenga otra ficha"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Revisar y fusionar" }).click();
  await field("Otra ficha de esta persona").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Ver cómo quedaría" }).click();
  await expect(visible("Así quedará")).toBeVisible();
  await page.getByRole("button", { name: "Fusionar fichas" }).click();
  await expect(page).toHaveURL(/fusionada=1/, { timeout: 20_000 });
  await expect(visible("Fichas fusionadas.")).toBeVisible();
  await expect(visible("Con la ficha «Nuria Vidal»")).toBeVisible();
  await page.goto("/panel/clientes");
  await expect(
    page.getByRole("table").getByRole("link", { name: /^Nuria Vidal/ }),
  ).toHaveCount(1);

  // Right to erasure, with the name typed back.
  await page
    .getByRole("table")
    .getByRole("link", { name: /^Nuria Vidal/ })
    .click();
  await page.getByText("Datos y privacidad").filter({ visible: true }).click();
  await field("Escribe «Nuria Vidal Soler» para confirmar").fill("Nuria");
  await page.getByRole("button", { name: "Eliminar para siempre" }).click();
  await expect(visible("El nombre no coincide.")).toBeVisible();
  await field("Escribe «Nuria Vidal Soler» para confirmar").fill(
    "nuria vidal soler",
  );
  await page.getByRole("button", { name: "Eliminar para siempre" }).click();
  await expect(page).toHaveURL(/eliminado=1/, { timeout: 20_000 });
  await expect(visible("Cliente eliminado.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
});
