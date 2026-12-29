// Domain: pure TypeScript. A business (tenant) that uses the product, and its branding.
import { z } from "zod";

export type Role = "owner" | "admin" | "member";

export interface Tenant {
  readonly id: string;
  readonly name: string;
  /** Public address: /{slug}. */
  readonly slug: string;
  /** "#RRGGBB". Used for buttons and accents on the booking pages. */
  readonly brandColor: string;
  readonly logoUrl: string | null;
  readonly timeZone: string;
  readonly welcomeMessage: string | null;
  /** Where booking notices go. Null = the owner's email. */
  readonly notifyEmail: string | null;
  /** How many days ahead the team can book from the panel (1-730). */
  readonly panelMaxDaysAhead: number;
  /** Clients get an email the day before their booking. */
  readonly remindersEnabled: boolean;
  /** With several resources, clients pick one ("¿Con quién?"). */
  readonly clientsChooseResource: boolean;
  /** Null until the owner fills it in and accepts the contract. */
  readonly legal: TenantLegal | null;
  /** Months without bookings after which a client's data is erased. */
  readonly retentionMonths: number;
  readonly createdAt: Date;
}

/** Who answers for the clients' data, and the contract they accepted with us. */
export interface TenantLegal {
  readonly name: string;
  readonly taxId: string;
  readonly address: string;
  /** Where clients write to exercise their rights. Public. */
  readonly privacyEmail: string;
  /** Company register or professional body details, when they apply. */
  readonly extra: string | null;
  /** Data protection officer, when there is one. */
  readonly dpo: string | null;
  readonly contractVersion: string;
  readonly contractAcceptedAt: Date;
  /** Name of the person who accepted it. */
  readonly contractAcceptedBy: string;
}

export interface Membership {
  readonly tenant: Tenant;
  readonly userId: string;
  readonly role: Role;
}

export type TenantField =
  | "name"
  | "slug"
  | "brandColor"
  | "logoUrl"
  | "timeZone"
  | "welcomeMessage"
  | "notifyEmail"
  | "panelMaxDaysAhead"
  | "legalName"
  | "taxId"
  | "legalAddress"
  | "privacyEmail"
  | "legalExtra"
  | "dpoContact"
  | "retentionMonths"
  | "terms"
  | "contract"
  | "notHealth";

export class InvalidTenantError extends Error {
  constructor(readonly fields: Partial<Record<TenantField, string>>) {
    super(`Invalid tenant: ${Object.keys(fields).join(", ")}`);
    this.name = "InvalidTenantError";
  }
}

export class TenantNotFoundError extends Error {
  constructor() {
    super("Tenant not found");
    this.name = "TenantNotFoundError";
  }
}

export class AlreadyMemberError extends Error {
  constructor() {
    super("The user already belongs to a tenant");
    this.name = "AlreadyMemberError";
  }
}

export class ForbiddenError extends Error {
  constructor() {
    super("The user's role does not allow this action");
    this.name = "ForbiddenError";
  }
}

export const DEFAULT_BRAND_COLOR = "#3450B0";
export const DEFAULT_TIME_ZONE = "Europe/Madrid";
export const DEFAULT_PANEL_MAX_DAYS_AHEAD = 90;
export const MAX_PANEL_DAYS_AHEAD = 730;
export const DEFAULT_RETENTION_MONTHS = 36;
export const RETENTION_OPTIONS = [12, 24, 36] as const;

/**
 * Version of src/legal/contrato-encargado.md and condiciones.md in force.
 * Change it with them: owners are asked to accept again before going on.
 */
export const CONTRACT_VERSION = "0.2";

/** Identity and contract in order: only then may clients' data be processed. */
export const legalReady = (
  tenant: Tenant,
): tenant is Tenant & { legal: TenantLegal } =>
  tenant.legal?.contractVersion === CONTRACT_VERSION;

/** Checks a Spanish NIF: DNI, NIE or a company's (formerly CIF). */
export function isSpanishTaxId(value: string): boolean {
  const person = /^([XYZ]?)(\d{7,8})([A-Z])$/.exec(value);
  if (person) {
    const [, prefix, digits, letter] = person;
    if (digits.length !== (prefix ? 7 : 8)) return false;
    const number = Number((prefix ? "XYZ".indexOf(prefix) : "") + digits);
    return "TRWAGMYFPDXBNJZSQVHLCKE"[number % 23] === letter;
  }
  const company = /^([ABCDEFGHJNPQRSUVW])(\d{7})([0-9A-J])$/.exec(value);
  if (!company) return false;
  const [, , digits, control] = company;
  let sum = 0;
  for (const [i, char] of [...digits].entries()) {
    const n = Number(char) * (i % 2 === 0 ? 2 : 1);
    sum += Math.floor(n / 10) + (n % 10);
  }
  const check = (10 - (sum % 10)) % 10;
  return control === String(check) || control === "JABCDEFGHI"[check];
}

/**
 * Slugs that would clash with app routes or look official.
 * Keep in sync with the top-level folders in src/app (a test checks it).
 */
export const RESERVED_SLUGS = new Set([
  "api",
  "app",
  "admin",
  "auth",
  "entrar",
  "registro",
  "panel",
  "onboarding",
  "reserva",
  "precios",
  "ayuda",
  "soporte",
  "legal",
  "logo",
  "comunicaciones",
  "recuperar",
  "restablecer",
  "privacidad",
  "cookies",
  "aviso-legal",
  "terminos",
  "blog",
  "www",
  "static",
  "_next",
]);

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const emptyToNull = (value: string) => value || null;

const slugSchema = z
  .string()
  .trim()
  .min(3, "Mínimo 3 caracteres")
  .max(40, "Máximo 40 caracteres")
  .regex(SLUG, "Solo minúsculas, números y guiones")
  .refine(
    (value) => !RESERVED_SLUGS.has(value),
    "Esta dirección está reservada",
  );

const nameSchema = z
  .string()
  .trim()
  .min(2, "Escribe el nombre de la empresa")
  .max(80, "Máximo 80 caracteres");

const timeZoneSchema = z.string().refine(isTimeZone, "Zona horaria no válida");

const newTenantSchema = z.object({
  name: nameSchema,
  slug: slugSchema,
  timeZone: timeZoneSchema,
});

const brandingSchema = z.object({
  name: nameSchema,
  brandColor: z.string().trim().regex(HEX_COLOR, "Usa un color como #3450B0"),
  timeZone: timeZoneSchema,
  welcomeMessage: z
    .string()
    .trim()
    .max(500, "Máximo 500 caracteres")
    .transform(emptyToNull),
  notifyEmail: z
    .union([z.literal(""), z.email("Revisa el correo")])
    .transform(emptyToNull),
  /** Optional: when left out, the current value is kept. */
  panelMaxDaysAhead: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) =>
      value === undefined || value === "" ? undefined : Number(value),
    )
    .pipe(
      z
        .number("Escribe un número de días")
        .int("Escribe un número entero de días")
        .min(1, "Mínimo 1 día")
        .max(MAX_PANEL_DAYS_AHEAD, `Máximo ${MAX_PANEL_DAYS_AHEAD} días`)
        .optional(),
    ),
  /** Optional: when left out, the current value is kept. */
  remindersEnabled: z.boolean().optional(),
});

const legalSchema = z.object({
  legalName: z
    .string()
    .trim()
    .min(3, "Escribe el nombre completo o la razón social")
    .max(150, "Máximo 150 caracteres"),
  taxId: z
    .string()
    .transform((value) => value.replace(/[\s.-]/g, "").toUpperCase())
    .refine(isSpanishTaxId, "Revisa el NIF: no es válido"),
  legalAddress: z
    .string()
    .trim()
    .min(10, "Escribe la dirección completa")
    .max(250, "Máximo 250 caracteres"),
  privacyEmail: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Revisa el correo")),
  legalExtra: z
    .string()
    .trim()
    .max(300, "Máximo 300 caracteres")
    .transform(emptyToNull),
  dpoContact: z
    .string()
    .trim()
    .max(200, "Máximo 200 caracteres")
    .transform(emptyToNull),
  retentionMonths: z.coerce
    .number()
    .refine(
      (value) => (RETENTION_OPTIONS as readonly number[]).includes(value),
      "Elige un plazo de la lista",
    ),
  terms: z.literal(true, "Tienes que aceptarlas para continuar"),
  contract: z.literal(true, "Tienes que aceptarlo para continuar"),
  notHealth: z.literal(true, "Tienes que confirmarlo para continuar"),
});

const legalDataSchema = legalSchema.omit({
  terms: true,
  contract: true,
  notHealth: true,
});

export type LegalDataInput = z.input<typeof legalDataSchema>;
/** Later corrections: the contract stays as accepted. */
export const parseLegalData = (input: LegalDataInput) =>
  parse(legalDataSchema, input);

export type LegalInput = z.input<typeof legalSchema>;
export const parseLegal = (input: LegalInput) => parse(legalSchema, input);

export const MAX_LOGO_BYTES = 300_000;

/** PNG, JPEG or WebP by its first bytes. SVG is out: it can carry scripts. */
export function logoMime(data: Uint8Array): string | null {
  const starts = (...bytes: number[]) => bytes.every((b, i) => data[i] === b);
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...data.slice(from, to));
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

export type NewTenantInput = z.input<typeof newTenantSchema>;
export type BrandingInput = z.input<typeof brandingSchema>;
export type Branding = z.output<typeof brandingSchema>;

function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fields: Partial<Record<TenantField, string>> = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0] as TenantField;
      fields[key] ??= issue.message;
    }
    throw new InvalidTenantError(fields);
  }
  return result.data;
}

export function parseNewTenant(input: NewTenantInput) {
  const raw = { ...input, slug: input.slug || slugify(input.name ?? "") };
  return parse(newTenantSchema, raw);
}

export function parseBranding(input: BrandingInput): Branding {
  return parse(brandingSchema, input);
}

export function canManage(role: Role): boolean {
  return role === "owner" || role === "admin";
}

/** Relative luminance (WCAG 2.1) of a "#RRGGBB" color. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const value = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Text color that reads best on top of the brand color (white or near-black). */
export function textOnBrand(brandColor: string): "#FFFFFF" | "#111827" {
  return contrastRatio(brandColor, "#FFFFFF") >=
    contrastRatio(brandColor, "#111827")
    ? "#FFFFFF"
    : "#111827";
}
