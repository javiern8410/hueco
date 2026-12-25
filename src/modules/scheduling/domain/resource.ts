// Domain: pure TypeScript. A chair, table or professional with its own agenda.
import type { TimeRange } from "./availability";
import type { LocalDate } from "./time";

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
