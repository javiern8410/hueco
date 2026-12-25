import { describe, expect, it } from "vitest";
import type { WeeklySchedule } from "./availability";
import { rangesOn, type ScheduleWithExceptions } from "./date-exceptions";
import {
  byLeastBusy,
  firstResource,
  intersectRanges,
  type Resource,
} from "./resource";
import { computeSlots, type SlotRules } from "./slots";

const h = (hours: number) => hours * 60;
const week = (ranges: { start: number; end: number }[]) => [
  ranges,
  ranges,
  ranges,
  ranges,
  ranges,
  ranges,
  ranges,
];
/** Open every day, 9:00-14:00 and 16:00-20:00. */
const business: WeeklySchedule = {
  timeZone: "Europe/Madrid",
  days: week([
    { start: h(9), end: h(14) },
    { start: h(16), end: h(20) },
  ]),
};
const rules: SlotRules = {
  durationMinutes: 60,
  slotIntervalMinutes: null,
  bufferBeforeMinutes: 0,
  bufferAfterMinutes: 0,
  minNoticeMinutes: 0,
  maxDaysAhead: 365,
};
const now = new Date("2027-01-01T12:00:00Z");
const iso = (slots: Date[]) => slots.map((s) => s.toISOString());

describe("resource hours", () => {
  it("keeps only the part of its own hours inside the business's", () => {
    expect(
      intersectRanges(
        [
          { start: h(9), end: h(14) },
          { start: h(16), end: h(20) },
        ],
        [{ start: h(12), end: h(18) }],
      ),
    ).toEqual([
      { start: h(12), end: h(14) },
      { start: h(16), end: h(18) },
    ]);
    expect(intersectRanges([{ start: h(9), end: h(10) }], [])).toEqual([]);
  });

  it("follows the business's hours and closed days unless narrowed", () => {
    const schedule: ScheduleWithExceptions = {
      ...business,
      exceptions: [
        {
          id: "x",
          tenantId: "t",
          startsOn: "2027-01-06",
          endsOn: "2027-01-06",
          ranges: [],
          note: "Reyes",
          createdAt: now,
        },
      ],
      resource: {
        days: week([{ start: h(10), end: h(18) }]),
        timeOff: [{ startsOn: "2027-01-08", endsOn: "2027-01-09" }],
      },
    };
    expect(rangesOn(schedule, "2027-01-05")).toEqual([
      { start: h(10), end: h(14) },
      { start: h(16), end: h(18) },
    ]);
    // The business is closed: so is every resource.
    expect(rangesOn(schedule, "2027-01-06")).toEqual([]);
    // Its days off.
    expect(rangesOn(schedule, "2027-01-08")).toEqual([]);
    expect(rangesOn(schedule, "2027-01-09")).toEqual([]);
    // No hours of its own: the business's.
    expect(
      rangesOn(
        { ...schedule, resource: { days: null, timeOff: [] } },
        "2027-01-05",
      ),
    ).toEqual(business.days[2]);
  });

  it("gives its slots in local time across the clock change", () => {
    // Spain moves the clock forward on Sunday 28 March 2027 at 2:00.
    const schedule: ScheduleWithExceptions = {
      ...business,
      resource: { days: week([{ start: h(10), end: h(12) }]), timeOff: [] },
    };
    const slots = computeSlots({
      schedule,
      rules,
      busy: [],
      now,
      from: new Date("2027-03-27T00:00:00+01:00"),
      to: new Date("2027-03-29T00:00:00+02:00"),
    });
    expect(iso(slots)).toEqual([
      "2027-03-27T09:00:00.000Z", // Saturday 10:00, UTC+1
      "2027-03-27T10:00:00.000Z",
      "2027-03-28T08:00:00.000Z", // Sunday 10:00, UTC+2
      "2027-03-28T09:00:00.000Z",
    ]);
  });
});

describe("choosing a resource", () => {
  const seat = (id: string, position: number): Resource => ({
    ...firstResource("t", now),
    id,
    position,
  });

  it("tries the least busy first, then by position", () => {
    const order = byLeastBusy([
      { resource: seat("a", 0), bookings: 3 },
      { resource: seat("b", 1), bookings: 1 },
      { resource: seat("c", 2), bookings: 1 },
    ]).map((c) => c.resource.id);
    expect(order).toEqual(["b", "c", "a"]);
  });

  it("gives the first resource the business's id", () => {
    expect(firstResource("t1", now)).toMatchObject({
      id: "t1",
      tenantId: "t1",
      active: true,
    });
  });
});
