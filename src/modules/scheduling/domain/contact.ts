// Domain: pure TypeScript. A client of the tenant (the CRM side).
import { z } from "zod";

export interface Contact {
  readonly id: string;
  readonly tenantId: string;
  /** Null for clients added by hand who gave only a phone number. */
  readonly email: string | null;
  readonly name: string;
  readonly phone: string | null;
  readonly notes: string | null;
  /** Free labels chosen by the business ("Bono 10", "Prefiere tardes"). */
  readonly tags: readonly string[];
  readonly createdAt: Date;
}

export interface ContactSummary extends Contact {
  /** Confirmed bookings, past and upcoming. */
  readonly bookingsCount: number;
  /** Past bookings the client did not come to. */
  readonly noShowCount: number;
  readonly lastBookingAt: Date | null;
  readonly nextBookingAt: Date | null;
}

/** The editable part of a contact: what the business types in the panel. */
export interface ContactDetails {
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly tags: readonly string[];
}

export class ContactNotFoundError extends Error {
  constructor() {
    super("Contact not found");
    this.name = "ContactNotFoundError";
  }
}

/** Another contact of the same tenant already uses this email. */
export class ContactEmailTakenError extends Error {
  constructor(readonly existingId: string | null = null) {
    super("Contact email already in use");
    this.name = "ContactEmailTakenError";
  }
}

export const MAX_NOTES_LENGTH = 5000;
export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 30;

/**
 * Cleans a list of tags: trims, collapses spaces, drops empties and
 * case-insensitive duplicates (first spelling wins), caps length and count.
 */
export function normalizeTags(raw: Iterable<string>): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const value of raw) {
    const tag = value.replace(/\s+/g, " ").trim().slice(0, MAX_TAG_LENGTH);
    const key = tag.toLocaleLowerCase("es");
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length === MAX_TAGS) break;
  }
  return tags;
}

/** "Bono 10, VIP" → ["Bono 10", "VIP"]. Commas separate tags in the form. */
export const parseTagList = (value: string) => normalizeTags(value.split(","));

/** Empty text becomes null, then the schema checks what is left. */
const blankToNull = (value: string) => value || null;

const contactDetailsSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Escribe el nombre")
      .max(100, "Máximo 100 caracteres"),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .transform(blankToNull)
      .pipe(z.email("Revisa el correo electrónico").nullable()),
    phone: z
      .string()
      .trim()
      .transform(blankToNull)
      .pipe(
        z
          .string()
          .max(30, "Teléfono demasiado largo")
          .regex(/^[+\d\s().-]+$/, "Revisa el teléfono")
          .nullable(),
      ),
    tags: z.string().default("").transform(parseTagList),
  })
  .refine((value) => value.email || value.phone, {
    message: "Escribe al menos el correo o el teléfono",
    path: ["email"],
  });

export type ContactDetailsInput = z.input<typeof contactDetailsSchema>;
export type ContactField = "name" | "email" | "phone" | "tags";

export function parseContactDetails(
  input: ContactDetailsInput,
):
  | { ok: true; value: ContactDetails }
  | { ok: false; fields: Partial<Record<ContactField, string>> } {
  const result = contactDetailsSchema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const fields: Partial<Record<ContactField, string>> = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as ContactField;
    fields[key] ??= issue.message;
  }
  return { ok: false, fields };
}
