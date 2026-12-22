import { describe, expect, it } from "vitest";
import { defaultSchedule, InvalidScheduleError } from "./availability";
import {
  type DateException,
  overlaps,
  parseDateException,
  rangesOn,
} from "./date-exceptions";
import { computeSlots, type SlotRules } from "./slots";

const rules: SlotRules = {
  durationMinutes: 60,
  slotIntervalMinutes: null,
  bufferBeforeMinutes: 0,
  bufferAfterMinutes: 0,
  minNoticeMinutes: 0,
  maxDaysAhead: 60,
};
const now = new Date("2027-01-01T12:00:00Z");
const exception = (
  startsOn: string,
  endsOn: string,
  ranges: { start: number; end: number }[] = [],
): DateException => ({
  id: `${startsOn}-${endsOn}`,
  tenantId: "t1",
  startsOn,
  endsOn,
  ranges,
  note: null,
  createdAt: now,
});
// Mon 4 to Sun 10 Jan 2027, Madrid (UTC+1). Weekly: Mon-Fri 9-14 and 16-19.
const week = {
  from: new Date("2027-01-04T00:00:00+01:00"),
  to: new Date("2027-01-11T00:00:00+01:00"),
};
const madridDates = (slots: Date[]) => [
  ...new Set(
    slots.map((s) =>
      s.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }),
    ),
  ),
];

describe("date exceptions", () => {
  it("closes the days of a holiday and keeps the rest of the week", () => {
    const schedule = {
      ...defaultSchedule("Europe/Madrid"),
      exceptions: [exception("2027-01-05", "2027-01-06")],
    };
    const slots = computeSlots({ schedule, rules, busy: [], now, ...week });
    expect(madridDates(slots)).toEqual([
      "2027-01-04",
      "2027-01-07",
      "2027-01-08",
    ]);
  });

  it("gives a day its own hours, even a day the week has closed", () => {
    const schedule = {
      ...defaultSchedule("Europe/Madrid"),
      exceptions: [
        exception("2027-01-04", "2027-01-04", [{ start: 600, end: 720 }]),
        exception("2027-01-09", "2027-01-09", [{ start: 540, end: 600 }]),
      ],
    };
    const slots = computeSlots({ schedule, rules, busy: [], now, ...week });
    const monday = slots.filter(
      (s) => s < new Date("2027-01-05T00:00:00+01:00"),
    );
    expect(monday.map((s) => s.toISOString())).toEqual([
      "2027-01-04T09:00:00.000Z",
      "2027-01-04T10:00:00.000Z",
    ]);
    expect(madridDates(slots)).toContain("2027-01-09");
    expect(rangesOn(schedule, "2027-01-10")).toEqual([]);
  });

  it("checks dates, hours and length", () => {
    const today = "2027-01-01";
    expect(
      parseDateException(
        { startsOn: "2027-01-06", ranges: [], note: "  Reyes  " },
        today,
      ),
    ).toEqual({
      startsOn: "2027-01-06",
      endsOn: "2027-01-06",
      ranges: [],
      note: "Reyes",
    });
    expect(
      parseDateException(
        {
          startsOn: "2027-12-24",
          endsOn: "2027-12-24",
          ranges: [
            { start: "16:00", end: "18:00" },
            { start: "09:00", end: "13:00" },
          ],
        },
        today,
      ).ranges,
    ).toEqual([
      { start: 540, end: 780 },
      { start: 960, end: 1080 },
    ]);
    for (const bad of [
      { startsOn: "2027-02-30", ranges: [] },
      { startsOn: "2027-01-10", endsOn: "2027-01-09", ranges: [] },
      { startsOn: "2026-12-20", endsOn: "2026-12-31", ranges: [] },
      { startsOn: "2027-01-10", endsOn: "2028-01-11", ranges: [] },
      { startsOn: "2027-01-10", ranges: [{ start: "14:00", end: "10:00" }] },
      {
        startsOn: "2027-01-10",
        ranges: [
          { start: "09:00", end: "12:00" },
          { start: "11:00", end: "13:00" },
        ],
      },
    ])
      expect(() => parseDateException(bad, today)).toThrow(
        InvalidScheduleError,
      );
  });

  it("knows when two periods share a day", () => {
    const a = exception("2027-08-01", "2027-08-15");
    expect(overlaps(a, exception("2027-08-15", "2027-08-20"))).toBe(true);
    expect(overlaps(a, exception("2027-07-20", "2027-08-01"))).toBe(true);
    expect(overlaps(a, exception("2027-08-16", "2027-08-20"))).toBe(false);
  });
});
