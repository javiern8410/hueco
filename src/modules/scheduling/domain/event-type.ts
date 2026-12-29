// Domain: pure TypeScript. A bookable service ("event type" in Cal.com terms).
import { z } from "zod";

export const LOCATION_TYPES = [
  "in_person",
  "phone",
  "video",
  "custom",
] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

export interface EventType {
  readonly id: string;
  readonly tenantId: string;
  readonly title: string;
  readonly slug: string;
  readonly description: string | null;
  /** Total price with taxes, or how it is worked out. Null: not bookable online. */
  readonly price: string | null;
  readonly durationMinutes: number;
  readonly locationType: LocationType;
  /** Address, phone or meeting link, depending on locationType. */
  readonly locationValue: string | null;
  readonly bufferBeforeMinutes: number;
  readonly bufferAfterMinutes: number;
  readonly minNoticeMinutes: number;
  readonly maxDaysAhead: number;
  /** Step between slot starts. Null = same as the duration. */
  readonly slotIntervalMinutes: number | null;
  readonly active: boolean;
  readonly createdAt: Date;
}

export type EventTypeField =
  | "title"
  | "slug"
  | "description"
  | "price"
  | "durationMinutes"
  | "locationType"
  | "locationValue"
  | "bufferBeforeMinutes"
  | "bufferAfterMinutes"
  | "minNoticeMinutes"
  | "maxDaysAhead"
  | "slotIntervalMinutes";

export class InvalidEventTypeError extends Error {
  constructor(readonly fields: Partial<Record<EventTypeField, string>>) {
    super(`Invalid event type: ${Object.keys(fields).join(", ")}`);
    this.name = "InvalidEventTypeError";
  }
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Service addresses that would clash with pages under /{negocio}.
 * Keep in sync with the folders in src/app/[tenant] (a test checks it).
 */
export const RESERVED_EVENT_SLUGS: ReadonlySet<string> = new Set([
  "privacidad",
]);

/** "Primera visita (30')" -> "primera-visita-30". */
export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

const minutes = (max: number, message: string) =>
  z.coerce.number().int(message).min(0, message).max(max, message);

const eventTypeSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Escribe un nombre de al menos 2 letras")
    .max(80, "Máximo 80 caracteres"),
  slug: z
    .string()
    .trim()
    .max(60, "Máximo 60 caracteres")
    .regex(SLUG_PATTERN, "Solo minúsculas, números y guiones")
    .refine(
      (value) => !RESERVED_EVENT_SLUGS.has(value),
      "Esta dirección está reservada",
    ),
  description: z
    .string()
    .trim()
    .max(1000, "Máximo 1000 caracteres")
    .transform((value) => value || null),
  price: z
    .string()
    .trim()
    .min(1, "Escribe el precio total con impuestos, o cómo se calcula")
    .max(120, "Máximo 120 caracteres"),
  durationMinutes: z.coerce
    .number()
    .int("Duración no válida")
    .min(5, "Mínimo 5 minutos")
    .max(720, "Máximo 12 horas"),
  locationType: z.enum(LOCATION_TYPES, "Elige un tipo de lugar"),
  locationValue: z
    .string()
    .trim()
    .max(300, "Máximo 300 caracteres")
    .transform((value) => value || null),
  bufferBeforeMinutes: minutes(240, "Entre 0 y 240 minutos"),
  bufferAfterMinutes: minutes(240, "Entre 0 y 240 minutos"),
  minNoticeMinutes: minutes(60 * 24 * 30, "Entre 0 y 30 días"),
  maxDaysAhead: z.coerce
    .number()
    .int("Número de días no válido")
    .min(1, "Al menos 1 día")
    .max(365, "Máximo 365 días"),
  slotIntervalMinutes: z
    .union([z.literal(""), z.null(), z.coerce.number().int().min(5).max(720)])
    .transform((value) => (value === "" || value === null ? null : value)),
  active: z.boolean(),
});

export type EventTypeInput = z.input<typeof eventTypeSchema>;
export type EventTypeData = z.output<typeof eventTypeSchema>;

export function parseEventType(input: EventTypeInput): EventTypeData {
  const raw = { ...input };
  if (!raw.slug && typeof raw.title === "string") raw.slug = slugify(raw.title);
  const result = eventTypeSchema.safeParse(raw);
  if (!result.success) {
    const fields: Partial<Record<EventTypeField, string>> = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0] as EventTypeField;
      fields[key] ??= issue.message;
    }
    throw new InvalidEventTypeError(fields);
  }
  const data = result.data;
  if (
    data.locationType === "video" &&
    data.locationValue &&
    !data.locationValue.startsWith("https://")
  ) {
    throw new InvalidEventTypeError({
      locationValue: "El enlace debe empezar por https://",
    });
  }
  return data;
}
