import { expect, type Page } from "@playwright/test";

/** The local mailbox (scripts/local-mail.mjs) the app under test sends to. */
export const MAILBOX = process.env.E2E_MAILBOX_URL ?? "http://127.0.0.1:3026";

/** The previous page can stay mounted (hidden): match visible fields only. */
export const field = (page: Page, label: string | RegExp) =>
  page
    .getByLabel(label, { exact: typeof label === "string" })
    .filter({ visible: true });

type Email = { to: string[]; subject: string; text: string };

export async function emailsTo(page: Page, to: string): Promise<Email[]> {
  const response = await page.request.get(
    `${MAILBOX}/emails?to=${encodeURIComponent(to)}`,
  );
  return response.json();
}

/** Waits for an email and returns it. The link comes last, before the footer. */
export async function emailWith(page: Page, to: string, subject: string) {
  let found: Email | undefined;
  await expect(async () => {
    found = (await emailsTo(page, to)).findLast((e) =>
      e.subject.includes(subject),
    );
    expect(found, `${subject} → ${to}`).toBeTruthy();
  }).toPass({ timeout: 15_000 });
  const email = found as Email;
  return { ...email, link: /: (https?:\/\/\S+)/.exec(email.text)?.[1] ?? "" };
}

export const PASSWORD = "una-clave-larga-123";

/** Creates an account and confirms its email. Ends on the sign-in page. */
export async function createAccount(page: Page, name: string, email: string) {
  await page.goto("/registro");
  await field(page, "Tu nombre").fill(name);
  await field(page, "Correo electrónico").fill(email);
  await field(page, "Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/entrar\?revisa=1/);
  const { link } = await emailWith(page, email, "Confirma tu correo");
  await page.goto(link);
  await expect(page.getByText("Correo confirmado.")).toBeVisible();
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await field(page, "Correo electrónico").fill(email);
  await field(page, "Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

export async function acceptContract(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Datos legales de tu negocio" }),
  ).toBeVisible();
  await field(page, /^Razón social/).fill("Negocio de Prueba, S. L.");
  await field(page, "NIF").fill("B12345674");
  await field(page, "Domicilio").fill("Calle de la Prueba 1, 46001 Valencia");
  await field(page, /no es un centro ni un profesional sanitario/).check();
  await field(page, /^Acepto las condiciones/).check();
  await field(page, /^Puedo obligar a mi negocio/).check();
  await page.getByRole("button", { name: "Aceptar y continuar" }).click();
  await expect(page).toHaveURL(/\/panel\/servicios/);
}

/** Account, business and contract: the panel is open when it ends. */
export async function openBusiness(
  page: Page,
  owner: { name: string; email: string },
  business: { name: string; slug: string },
) {
  await createAccount(page, owner.name, owner.email);
  await signIn(page, owner.email);
  await expect(page).toHaveURL(/\/onboarding/);
  await field(page, "Nombre del negocio").fill(business.name);
  await field(page, "Dirección de tu página de reservas").fill(business.slug);
  await page.getByRole("button", { name: "Crear mi agenda" }).click();
  await acceptContract(page);
}
