// Domain: pure TypeScript. Blocking of erased or corrected data
// (LOPDGDD art. 32) and how long clients' data is kept.
import type { ActivityEntry } from "./activity";
import type { Booking } from "./booking";
import type { ConsentEvent } from "./consent";
import type { Contact } from "./contact";

export type BlockReason = "erasure" | "rectification" | "merge" | "retention";

/** Sealed copy that the app never reads: only for judges and authorities. */
export interface BlockedRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly reason: BlockReason;
  /** Already encrypted. */
  readonly payload: string;
  readonly blockedAt: Date;
  readonly destroyAt: Date;
}

/** The longest limitation period for data protection breaches (LOPDGDD art. 72). */
export const BLOCK_YEARS = 3;

/** Same day of the month, or its last day when it is shorter. */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const last = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, last));
  return result;
}

export const destroyDate = (blockedAt: Date) =>
  addMonths(blockedAt, BLOCK_YEARS * 12);

/** Everything the app held about the person, for the sealed copy. */
export const blockedPayload = (data: {
  contact?: Partial<Contact>;
  /** A booking's note that was corrected or removed. */
  bookingNote?: { bookingId: string; internalNote: string };
  bookings?: readonly Booking[];
  activity?: readonly ActivityEntry[];
  consent?: readonly ConsentEvent[];
}) =>
  JSON.stringify({
    ...data,
    // The secrets of links are not evidence of anything.
    bookings: data.bookings?.map(({ manageToken: _t, ...rest }) => rest),
    consent: data.consent?.map(({ token: _t, ...rest }) => rest),
  });

/** Adding to a text corrects nothing; changing or removing any of it does. */
export const dropsText = (before: string | null, after: string | null) =>
  before !== null && !(after ?? "").includes(before);
