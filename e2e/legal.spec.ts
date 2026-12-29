import { expect, test } from "@playwright/test";
import { product } from "../src/config/product";
import {
  acceptContract,
  createAccount,
  emailsTo,
  emailWith,
  field,
  PASSWORD,
  signIn,
} from "./helpers";

test.use({ actionTimeout: 8000 });

test("nothing about clients opens before the contract is accepted", async ({
  page,
}) => {
  const id = Date.now().toString(36);
  const email = `legal-${id}@example.com`;
  const slug = `legal-${id}`;
  await createAccount(page, "Eva Ríos", email);
  await signIn(page, email);
  await field(page, "Nombre del negocio").fill("Taller Eva");
  await field(page, "Dirección de tu página de reservas").fill(slug);
  await page.getByRole("button", { name: "Crear mi agenda" }).click();
  await expect(
    page.getByRole("heading", { name: "Datos legales de tu negocio" }),
  ).toBeVisible();

  for (const route of ["/panel", "/panel/clientes", "/panel/citas/nueva"]) {
    await page.goto(route);
    await expect(page, route).toHaveURL(/\/onboarding/);
  }
  const csv = await page.request.get("/panel/clientes/exportar", {
    maxRedirects: 0,
  });
  expect(csv.status()).toBe(307);
  // The public page is not up either: it could not say who is behind it.
  await page.goto(`/${slug}`);
  await expect(
    page.getByRole("heading", { name: "No encontramos esta página" }),
  ).toBeVisible();

  // Nothing is ticked beforehand, and nothing is accepted without ticking.
  await page.goto("/onboarding");
  for (const box of await page.getByRole("checkbox").all())
    await expect(box).not.toBeChecked();
  await field(page, "NIF").fill("12345678A");
  await page.getByRole("button", { name: "Aceptar y continuar" }).click();
  await expect(page.getByText("Revisa el NIF: no es válido")).toBeVisible();
  await expect(page.getByText("Tienes que aceptarlo")).toBeVisible();
  await acceptContract(page);

  // A copy by email, and the same text to download.
  const copy = await emailWith(page, email, `Tu contrato con ${product.name}`);
  expect(copy.text).toContain("Negocio de Prueba, S. L., NIF B12345674");
  expect(copy.text).toContain("Anexo 2. Subencargados autorizados");
  const contract = await page.request.get("/panel/ajustes/contrato");
  expect(await contract.text()).toContain("Aceptado por: Eva Ríos");

  // The public pages identify the business and explain what they do.
  await page.goto(`/${slug}/privacidad`);
  await expect(page.getByText("B12345674").first()).toBeVisible();
  await expect(page.getByText(/36 meses después/)).toBeVisible();

  // The period is the business's choice, and its clients read the new one.
  await page.goto("/panel/ajustes/legal");
  await field(page, /^Borrar los datos/).selectOption("12");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  await page.goto(`/${slug}/privacidad`);
  await expect(page.getByText(/12 meses después/)).toBeVisible();

  // Logos are checked by content, and served from here.
  await page.goto("/panel/ajustes");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  await field(page, "Logo (opcional)").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from("<svg onload=alert(1)>"),
  });
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Usa una imagen PNG, JPG o WebP")).toBeVisible();
  await field(page, "Logo (opcional)").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: png,
  });
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Cambios guardados.")).toBeVisible();
  await page.goto(`/${slug}`);
  const src = await page.getByAltText("Logo de Taller Eva").getAttribute("src");
  expect(src).toMatch(/^\/logo\//);
  const logo = await page.request.get(src ?? "");
  expect(logo.headers()["content-type"]).toBe("image/png");

  // Everything, in one structured file.
  const all = await page.request.get("/panel/ajustes/exportar");
  expect(await all.json()).toMatchObject({
    formato: "guardahora-1",
    negocio: { retentionMonths: 12, legal: { taxId: "B12345674" } },
    clientes: [],
  });
  await page.goto("/panel/ajustes/legal");
  await expect(
    page
      .getByRole("region", { name: "Registro del negocio" })
      .getByText("Exportó todos los datos del negocio"),
  ).toBeVisible();
});

test("accounts: confirmed email, short sessions and password recovery", async ({
  page,
  browser,
}) => {
  const id = Date.now().toString(36);
  const email = `cuenta-${id}@example.com`;
  const sessionCookie = async () =>
    (await page.context().cookies()).find((c) =>
      c.name.endsWith("session_token"),
    );

  await page.goto("/registro");
  await field(page, "Tu nombre").fill("Iván Mora");
  await field(page, "Correo electrónico").fill(email);
  await field(page, "Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/revisa=1/);
  expect(await sessionCookie()).toBeUndefined();
  await signIn(page, email);
  await expect(page.getByText(/confirma tu correo/)).toBeVisible();
  expect(await sessionCookie()).toBeUndefined();
  await page.goto((await emailWith(page, email, "Confirma tu correo")).link);

  // By default the cookie goes with the browser; ticking the box keeps it.
  await signIn(page, email);
  await expect(page).toHaveURL(/\/onboarding/);
  expect((await sessionCookie())?.expires).toBe(-1);
  const kept = await (await browser.newContext()).newPage();
  await kept.goto("/entrar");
  await field(kept, "Mantener la sesión iniciada").check();
  await signIn(kept, email);
  await expect(kept).toHaveURL(/\/onboarding/);
  const cookies = await kept.context().cookies();
  expect(
    cookies.find((c) => c.name.endsWith("session_token"))?.expires,
  ).toBeGreaterThan(Date.now() / 1000 + 29 * 86_400);

  // The same answer with and without an account behind the email.
  const guest = await (await browser.newContext()).newPage();
  for (const address of [`nadie-${id}@example.com`, email]) {
    await guest.goto("/recuperar");
    await field(guest, "Correo electrónico").fill(address);
    await guest.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(guest.getByText(/^Si hay una cuenta/)).toBeVisible();
  }
  const { link } = await emailWith(guest, email, "Cambia tu contraseña");
  expect(await emailsTo(guest, `nadie-${id}@example.com`)).toEqual([]);
  await guest.goto(link);
  await field(guest, "Contraseña nueva").fill("otra-clave-larga-456");
  await guest.getByRole("button", { name: "Cambiar la contraseña" }).click();
  await expect(guest.getByText("Contraseña cambiada.")).toBeVisible();
  // The sessions that were open are closed.
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/entrar/);
  await signIn(guest, email, "otra-clave-larga-456");
  await expect(guest).toHaveURL(/\/onboarding/);
});

test("legal pages are public and leave no blanks or cookies", async ({
  page,
}) => {
  for (const doc of [
    "aviso-legal",
    "privacidad",
    "cookies",
    "condiciones",
    "contrato-encargado",
  ]) {
    await page.goto(`/legal/${doc}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.locator("main").textContent()).not.toMatch(/\{\{|\*\*/);
    const file = await page.request.get(`/legal/${doc}/descargar`);
    expect(file.headers()["content-disposition"]).toContain("attachment");
  }
  expect(await page.context().cookies()).toEqual([]);
});

test("the daily tasks only answer to their secret", async ({ request }) => {
  for (const path of ["/api/cron/privacy", "/api/cron/reminders"])
    for (const authorization of ["", "Bearer undefined", "Bearer nope"]) {
      const response = await request.get(path, {
        headers: { authorization },
      });
      expect(response.status(), path).toBe(401);
    }
});

test("the sign-in endpoint limits password guesses per address", async ({
  request,
  baseURL,
}) => {
  const ip = (n: number) => `203.0.113.${n}`;
  const run = Math.floor(Math.random() * 200) + 1;
  const guess = (address: string) =>
    request.post("/api/auth/sign-in/email", {
      headers: { "x-real-ip": address, origin: baseURL ?? "" },
      data: { email: `nadie-${run}@example.com`, password: "no-es-esta-1" },
    });
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) statuses.push((await guess(ip(run))).status());
  expect(statuses.slice(0, 10)).not.toContain(429);
  expect(statuses[10]).toBe(429);
  // Someone else, from another address, can still try.
  expect((await guess(ip((run % 200) + 50))).status()).not.toBe(429);
});

test("password guesses against one account run out from any address", async ({
  request,
  baseURL,
}) => {
  const email = `objetivo-${crypto.randomUUID()}@example.com`;
  const guess = (n: number) =>
    request.post("/api/auth/sign-in/email", {
      headers: {
        "x-real-ip": `198.51.${Math.floor(n / 250)}.${(n % 250) + 1}`,
        origin: baseURL ?? "",
      },
      data: { email, password: "no-es-esta-1" },
    });
  const statuses: number[] = [];
  for (let i = 0; i < 51; i++) statuses.push((await guess(i)).status());
  expect(statuses.slice(0, 50)).not.toContain(429);
  expect(statuses[50]).toBe(429);
});
