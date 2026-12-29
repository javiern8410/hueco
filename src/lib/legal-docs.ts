import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { product } from "@/config/product";

// The legal texts live in src/legal/*.md, so each version is in git. Who we
// are comes from the environment: it is never written in the repository.

export const LEGAL_DOCS = {
  "aviso-legal": "Aviso legal",
  privacidad: "Política de privacidad",
  cookies: "Política de cookies",
  condiciones: "Condiciones de uso",
  "contrato-encargado": "Contrato de encargado del tratamiento",
} as const;

export type LegalDoc = keyof typeof LEGAL_DOCS;

export const isLegalDoc = (value: string): value is LegalDoc =>
  Object.hasOwn(LEGAL_DOCS, value);

const PENDING: Record<string, string> = {
  LEGAL_NAME: "[titular pendiente]",
  LEGAL_TAX_ID: "[NIF pendiente]",
  LEGAL_ADDRESS: "[domicilio pendiente]",
  LEGAL_EMAIL: "[correo pendiente]",
};

// The product's own name and domain come from src/config/product.ts.
const PRODUCT: Record<string, string> = {
  PRODUCT_NAME: product.name,
  PRODUCT_DOMAIN: product.domain,
};

/** Fills in who we are. Read from process.env so the pages build without it. */
export const fillIn = (text: string) =>
  text.replace(
    /\{\{(\w+)\}\}/g,
    (_, key: string) =>
      PRODUCT[key] || process.env[key] || PENDING[key] || `[${key}]`,
  );

export const legalText = (doc: LegalDoc) =>
  fillIn(
    readFileSync(join(process.cwd(), "src", "legal", `${doc}.md`), "utf8"),
  );

/** What a business accepts, word for word, with who accepts it on top. */
export function contractFor(accepted: {
  name: string;
  taxId: string;
  address: string;
  by: string;
  at: Date;
  retentionMonths: number;
}) {
  return [
    `# Contrato con ${product.name}`,
    [
      `- Negocio: ${accepted.name}, NIF ${accepted.taxId}`,
      `- Domicilio: ${accepted.address}`,
      `- Aceptado por: ${accepted.by}, que declara que puede obligar al negocio`,
      `- Fecha: ${accepted.at.toISOString()} (UTC)`,
      `- Plazo de conservación elegido: ${accepted.retentionMonths} meses`,
      "- Declara que no es un centro ni un profesional sanitario y que no guardará datos de salud",
    ].join("\n"),
    legalText("condiciones"),
    legalText("contrato-encargado"),
  ].join("\n\n");
}

/** Drops the few Markdown marks our texts use. */
export const plainText = (markdown: string) =>
  markdown.replace(/^#+ /gm, "").replace(/\*\*(.+?)\*\*/g, "$1");
