// Domain: pure TypeScript. A chair, table or professional with its own agenda.
import type { TimeRange } from "./availability";
import { addDays, isLocalDate, type LocalDate } from "./time";

/** person: a professional ("Lucía"); station: a chair or table ("Sillón 2"). */
export type ResourceKind = "person" | "station";

export interface Resource {
  readonly id: string;
  readonly tenantId: string;
  /** The name clients may see. A person's name is staff personal data. */
  readonly name: string;
  readonly kind: ResourceKind;
  /** Order in lists and columns, lowest first. */
  readonly position: number;
  /** Inactive resources take no new bookings; their bookings stay. */
  readonly active: boolean;
  readonly createdAt: Date;
}

/** Whole days a resource does not work, both ends included. */
export interface ResourceTimeOff {
  readonly id: string;
  readonly tenantId: string;
  readonly resourceId: string;
  readonly startsOn: LocalDate;
  readonly endsOn: LocalDate;
  readonly note: string | null;
  readonly createdAt: Date;
}

/** What narrows a resource's hours inside the business's. */
export interface ResourceLimits {
  /** Its own week (index = weekday, 0 Sunday). Null: the business's. */
  readonly days: readonly (readonly TimeRange[])[] | null;
  readonly timeOff: readonly Pick<ResourceTimeOff, "startsOn" | "endsOn">[];
}

/** How a client is told who attends them: "con Lucía", "en Sillón 2". */
export function whomPhrase(resource: Pick<Resource, "name" | "kind">): string {
  return `${resource.kind === "person" ? "con" : "en"} ${resource.name}`;
}

/**
 * A business's first resource: it has the business's id, so creating it
 * twice (two first bookings at once) leaves one. Hours: the business's.
 */
export function firstResource(tenantId: string, createdAt: Date): Resource {
  return {
    id: tenantId,
    tenantId,
    name: "Puesto 1",
    kind: "station",
    position: 0,
    active: true,
    createdAt,
  };
}

/** The parts of `ranges` that are also inside `within` (both sorted). */
export function intersectRanges(
  ranges: readonly TimeRange[],
  within: readonly TimeRange[],
): TimeRange[] {
  const out: TimeRange[] = [];
  for (const a of ranges)
    for (const b of within) {
      const start = Math.max(a.start, b.start);
      const end = Math.min(a.end, b.end);
      if (start < end) out.push({ start, end });
    }
  return out.sort((x, y) => x.start - y.start);
}

/**
 * Busiest last: the free resource with the fewest bookings that day goes
 * first, to share out the work; ties by position.
 */
export function byLeastBusy<T extends { resource: Resource; bookings: number }>(
  candidates: readonly T[],
): T[] {
  return [...candidates].sort(
    (a, b) =>
      a.bookings - b.bookings ||
      a.resource.position - b.resource.position ||
      a.resource.id.localeCompare(b.resource.id),
  );
}

export const MAX_RESOURCE_NAME = 40;
export const MAX_TIME_OFF_DAYS = 366;
export const MAX_TIME_OFF_NOTE = 80;

export type ResourceField = "name" | "kind";

export class InvalidResourceError extends Error {
  constructor(readonly fields: Partial<Record<ResourceField, string>>) {
    super(`Invalid resource: ${Object.keys(fields).join(", ")}`);
    this.name = "InvalidResourceError";
  }
}

export class ResourceNotFoundError extends Error {
  constructor() {
    super("Resource not found");
    this.name = "ResourceNotFoundError";
  }
}

/** A business needs at least one active resource to take bookings. */
export class LastResourceError extends Error {
  constructor() {
    super("The last active resource cannot be removed");
    this.name = "LastResourceError";
  }
}

export interface ResourceInput {
  name: string;
  kind: string;
}

/** Checks the name and kind; throws InvalidResourceError with reasons. */
export function parseResourceInput(input: ResourceInput): {
  name: string;
  kind: ResourceKind;
} {
  const fields: Partial<Record<ResourceField, string>> = {};
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) fields.name = "Ponle un nombre";
  else if (name.length > MAX_RESOURCE_NAME)
    fields.name = `Como mucho ${MAX_RESOURCE_NAME} caracteres`;
  const kind =
    input.kind === "person" || input.kind === "station" ? input.kind : null;
  if (!kind) fields.kind = "Elige persona o puesto";
  if (Object.keys(fields).length > 0 || !kind)
    throw new InvalidResourceError(fields);
  return { name, kind };
}

/** Checks a period of days off; throws Error with a reason in Spanish. */
export function parseTimeOff(
  input: { startsOn: string; endsOn?: string; note?: string },
  today: LocalDate,
): Pick<ResourceTimeOff, "startsOn" | "endsOn" | "note"> {
  const startsOn = input.startsOn.trim();
  const endsOn = (input.endsOn ?? "").trim() || startsOn;
  if (!isLocalDate(startsOn) || !isLocalDate(endsOn))
    throw new InvalidTimeOffError("Fecha no válida");
  if (endsOn < startsOn)
    throw new InvalidTimeOffError("La fecha final va antes de la inicial");
  if (endsOn < today)
    throw new InvalidTimeOffError("Esas fechas ya han pasado");
  if (addDays(startsOn, MAX_TIME_OFF_DAYS - 1) < endsOn)
    throw new InvalidTimeOffError("Como mucho un año seguido");
  const note = input.note?.trim().slice(0, MAX_TIME_OFF_NOTE) || null;
  return { startsOn, endsOn, note };
}

export class InvalidTimeOffError extends Error {
  constructor(readonly reason: string) {
    super(`Invalid time off: ${reason}`);
    this.name = "InvalidTimeOffError";
  }
}
