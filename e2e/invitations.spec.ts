import { expect, test } from "@playwright/test";
import {
  createAccount,
  emailWith,
  field,
  openBusiness,
  signIn,
} from "./helpers";

test("the owner invites a member, who joins with their own account and loses access when removed", async ({
  page,
  browser,
}) => {
  const id = Date.now().toString(36);
  const business = "Peluquería Invita";
  const lucia = `lucia-${id}@guardahora.test`;
  await openBusiness(
    page,
    { name: "Ana", email: `ana-inv-${id}@guardahora.test` },
    { name: business, slug: `invita-${id}` },
  );

  // From Team to its access page, and an invitation as a member.
  await page.goto("/panel/equipo");
  await page.getByRole("link", { name: /Acceso al panel/ }).click();
  await expect(
    page.getByRole("heading", { name: "Acceso al panel" }),
  ).toBeVisible();
  await field(page, "Correo electrónico").fill(lucia.toUpperCase());
  await page.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText(`Invitación enviada a ${lucia}`)).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Invitaciones pendientes" })
      .getByText(lucia),
  ).toBeVisible();

  // Lucía opens the link signed out, creates her account and joins.
  const { link } = await emailWith(page, lucia, "te invita al panel");
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await expect(
    other.getByRole("heading", { name: `Únete al panel de ${business}` }),
  ).toBeVisible();
  await expect(other.getByText(/^l…@guardahora\.test$/)).toBeVisible();
  await createAccount(other, "Lucía", lucia);
  await signIn(other, lucia);
  await expect(other).toHaveURL(/\/onboarding/);
  await other.getByRole("button", { name: `Unirme a ${business}` }).click();
  await expect(other).toHaveURL(/\/panel$/);

  // A member sees who is in, but cannot invite.
  await other.goto("/panel/equipo/acceso");
  await expect(other.getByText("Ana", { exact: true })).toBeVisible();
  await expect(
    other.getByRole("heading", { name: "Invitar a alguien" }),
  ).toHaveCount(0);

  // The link worked once.
  await other.goto(link);
  await expect(
    other.getByRole("heading", { name: "Esta invitación ya no vale" }),
  ).toBeVisible();

  // The owner sees it in the log and takes the access away.
  await page.reload();
  const people = page.getByRole("region", { name: /Personas/ });
  await expect(people.getByText("Lucía", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Invitaciones pendientes" }),
  ).toHaveCount(0);
  await people.getByText("Quitar acceso").click();
  await people
    .getByRole("button", { name: "Quitar el acceso a Lucía" })
    .click();
  await expect(page.getByText(/^Acceso quitado/)).toBeVisible();
  await expect(people.getByText("Lucía", { exact: true })).toHaveCount(0);

  await other.goto("/panel");
  await expect(other).toHaveURL(/\/onboarding/);
});

test("an invitation is only for its own address", async ({ page, browser }) => {
  const id = Date.now().toString(36);
  const invited = `pepe-${id}@guardahora.test`;
  await openBusiness(
    page,
    { name: "Eva", email: `eva-inv-${id}@guardahora.test` },
    { name: "Clínica Invita", slug: `clinica-inv-${id}` },
  );
  await page.goto("/panel/equipo/acceso");
  await field(page, "Correo electrónico").fill(invited);
  await page.getByRole("radio", { name: /Administrador/ }).check();
  await page.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText(`Invitación enviada a ${invited}`)).toBeVisible();
  const { link } = await emailWith(page, invited, "te invita al panel");

  // Someone else, signed in with another address, cannot use it.
  const intruder = await (await browser.newContext()).newPage();
  const intruderEmail = `intruso-${id}@guardahora.test`;
  await createAccount(intruder, "Intruso", intruderEmail);
  await signIn(intruder, intruderEmail);
  await expect(intruder).toHaveURL(/\/onboarding/);
  await expect(intruder.getByText("Clínica Invita")).toHaveCount(0);
  await intruder.goto(link);
  await expect(intruder.getByText(/la invitación es para/)).toBeVisible();
  await expect(intruder.getByRole("button", { name: /Unirme/ })).toHaveCount(0);

  // A wrong secret shows nothing about the business.
  await intruder.goto(link.replace(/t=[^&]+/, "t=otro"));
  await expect(
    intruder.getByRole("heading", { name: "Esta invitación ya no vale" }),
  ).toBeVisible();
  await expect(intruder.getByText("Clínica Invita")).toHaveCount(0);

  // The owner cancels it: the link stops working.
  await page.getByRole("button", { name: "Anular" }).click();
  await expect(
    page.getByRole("region", { name: "Invitaciones pendientes" }),
  ).toHaveCount(0);
  await intruder.goto(link);
  await expect(
    intruder.getByRole("heading", { name: "Esta invitación ya no vale" }),
  ).toBeVisible();
});
