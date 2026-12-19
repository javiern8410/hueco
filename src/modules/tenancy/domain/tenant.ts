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
  readonly createdAt: Date;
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
  | "panelMaxDaysAhead";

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

/**
 * Slugs that would clash with app routes or look official.
 * Keep in sync with the top-level folders in src/app.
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
  logoUrl: z
    .string()
    .trim()
    .max(500, "Enlace demasiado largo")
    .refine(
      (value) => value === "" || /^https:\/\/\S+$/.test(value),
      "El logo debe ser un enlace https://",
    )
    .transform(emptyToNull),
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
});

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
