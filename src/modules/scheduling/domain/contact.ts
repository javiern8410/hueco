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
  /** Consent to marketing emails, apart from booking notices (LSSI-CE art. 21). */
  readonly marketingConsent: MarketingConsent;
  /** Set while its use is limited (RGPD art. 18): kept, but not used. */
  readonly restrictedAt: Date | null;
  readonly createdAt: Date;
}

export interface MarketingConsent {
  readonly given: boolean;
  /** When it was given or withdrawn. Null if never asked. */
  readonly at: Date | null;
  /** online: when booking; panel: through the team; email: their own link. */
  readonly source: "online" | "panel" | "email" | null;
}

/** Instead of the name, on the bookings of an erased client. Not "anonymous". */
export const ERASED_NAME = "Sin datos del cliente";

export const NO_CONSENT: MarketingConsent = {
  given: false,
  at: null,
  source: null,
};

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
/** Erasing needs the client's name typed back, so it is never a slip. */
export class ErasureNotConfirmedError extends Error {
  constructor() {
    super("Erasure not confirmed");
    this.name = "ErasureNotConfirmedError";
  }
}

/** Pending bookings are cancelled first, one by one, telling the client. */
export class ContactHasPendingBookingsError extends Error {
  constructor(readonly pending: number) {
    super(`Contact has ${pending} pending bookings`);
    this.name = "ContactHasPendingBookingsError";
  }
}

/** The card is on hold until the client's request is settled. */
export class ContactRestrictedError extends Error {
  constructor() {
    super("The use of this contact is limited");
    this.name = "ContactRestrictedError";
  }
}

export class InvalidMergeError extends Error {
  constructor() {
    super("Pick another card of this business");
    this.name = "InvalidMergeError";
  }
}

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

/**
 * The card that results from merging `remove` into `keep`: keep's data wins,
 * the gaps are filled from the other card, tags are joined and notes appended.
 * Consent belongs to an email address: it is kept only with that address, and
 * a later "no" on either card wins.
 */
export function mergeContacts(keep: Contact, remove: Contact): Contact {
  const notes = [keep.notes, remove.notes]
    .filter((n): n is string => Boolean(n?.trim()))
    .join("\n\n")
    .slice(0, MAX_NOTES_LENGTH);
  const [own, other] = keep.email
    ? [keep.marketingConsent, remove.marketingConsent]
    : [remove.marketingConsent, keep.marketingConsent];
  const laterNo =
    !other.given && (other.at?.getTime() ?? 0) > (own.at?.getTime() ?? 0);
  return {
    ...keep,
    email: keep.email ?? remove.email,
    phone: keep.phone ?? remove.phone,
    notes: notes || null,
    tags: normalizeTags([...keep.tags, ...remove.tags]),
    marketingConsent: laterNo ? other : own,
    createdAt: new Date(
      Math.min(remove.createdAt.getTime(), keep.createdAt.getTime()),
    ),
  };
}

/** Typing the client's name confirms erasing them (case and spaces aside). */
export function confirmsErasure(typed: string, name: string): boolean {
  const norm = (value: string) =>
    value.replace(/\s+/g, " ").trim().toLocaleLowerCase("es");
  return norm(typed) !== "" && norm(typed) === norm(name);
}

/** Cards that look like the same person: same email, phone digits or name. */
export function likelyDuplicate(a: Contact, b: Contact): boolean {
  const digits = (phone: string | null) =>
    phone ? phone.replace(/\D/g, "").slice(-9) : "";
  const name = (value: string) =>
    value
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  return (
    (a.email !== null && a.email === b.email) ||
    (digits(a.phone).length >= 9 && digits(a.phone) === digits(b.phone)) ||
    name(a.name) === name(b.name)
  );
}
