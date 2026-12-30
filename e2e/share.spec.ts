import { expect, test } from "@playwright/test";
import { openBusiness } from "./helpers";

test("only the business and appointment pages can go inside another website", async ({
  request,
}) => {
  const frame = async (path: string) => {
    const response = await request.get(path, { maxRedirects: 0 });
    return {
      csp: response.headers()["content-security-policy"],
      xfo: response.headers()["x-frame-options"],
    };
  };
  for (const path of [
    "/",
    "/entrar",
    "/registro",
    "/panel",
    "/legal/privacidad",
  ]) {
    expect(await frame(path), path).toEqual({
      csp: "frame-ancestors 'none'",
      xfo: "DENY",
    });
  }
  for (const path of ["/un-negocio", "/un-negocio/un-servicio", "/reserva/x"]) {
    const { csp, xfo } = await frame(path);
    expect(csp, path).toBe("frame-ancestors https: http://localhost:*");
    expect(xfo, path).toBeUndefined();
  }
});

test("the owner shares the booking page: link, message, QR and code for the web", async ({
  page,
}) => {
  const id = Date.now().toString(36);
  const slug = `comparte-${id}`;
  await openBusiness(
    page,
    { name: "Marta", email: `marta-${id}@guardahora.test` },
    { name: "Barbería Norte", slug },
  );
  await page.goto("/panel");
  await page.getByRole("link", { name: /Compartir tu página/ }).click();
  await expect(
    page.getByRole("heading", { name: "Compartir tu página" }),
  ).toBeVisible();
  await expect(
    page.getByText(new RegExp(`^https?://[^ ]+/${slug}$`)).first(),
  ).toBeVisible();

  const whatsapp = page.getByRole("link", { name: "Enviar por WhatsApp" });
  const text = new URL(
    (await whatsapp.getAttribute("href")) ?? "",
  ).searchParams.get("text");
  expect(text).toContain("Barbería Norte");
  expect(text).toContain(`/${slug}`);

  await expect(page.getByRole("img", { name: /Código QR/ })).toBeVisible();
  // "Imprimir cartel" prints the poster alone, on one sheet.
  const pdf = (await page.pdf({ format: "A4" })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page[^s]/g)).toHaveLength(1);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Descargar QR" }).click();
  expect((await download).suggestedFilename()).toBe(`qr-${slug}.png`);

  await expect(page.getByText(/<iframe src="http/)).toBeVisible();
  await expect(page.getByText(/>Reservar cita<\/a>/)).toBeVisible();
});
