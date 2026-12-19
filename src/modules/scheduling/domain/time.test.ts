import { describe, expect, it } from "vitest";
import {
  addDays,
  eachDate,
  formatTime,
  isLocalDate,
  parseTime,
  weekdayOf,
  zonedParts,
  zonedToUtc,
} from "./time";

describe("time zone math", () => {
  it("converts Madrid wall time to UTC in winter and summer", () => {
    expect(
      zonedToUtc("2027-01-04", 9 * 60, "Europe/Madrid")?.toISOString(),
    ).toBe("2027-01-04T08:00:00.000Z");
    expect(
      zonedToUtc("2027-07-05", 9 * 60, "Europe/Madrid")?.toISOString(),
    ).toBe("2027-07-05T07:00:00.000Z");
  });

  it("handles the Canary Islands and America", () => {
    expect(
      zonedToUtc("2027-01-04", 9 * 60, "Atlantic/Canary")?.toISOString(),
    ).toBe("2027-01-04T09:00:00.000Z");
    expect(
      zonedToUtc("2027-01-04", 9 * 60, "America/Mexico_City")?.toISOString(),
    ).toBe("2027-01-04T15:00:00.000Z");
  });

  it("returns null for wall times skipped by the spring DST change", () => {
    // Madrid jumps from 02:00 to 03:00 on 2027-03-28.
    expect(zonedToUtc("2027-03-28", 2 * 60 + 30, "Europe/Madrid")).toBeNull();
    expect(
      zonedToUtc("2027-03-28", 3 * 60, "Europe/Madrid")?.toISOString(),
    ).toBe("2027-03-28T01:00:00.000Z");
  });

  it("reads the wall clock back", () => {
    expect(
      zonedParts(new Date("2027-01-04T23:30:00Z"), "Europe/Madrid"),
    ).toEqual({
      date: "2027-01-05",
      minutes: 30,
      weekday: 2,
    });
  });

  it("does calendar arithmetic", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(weekdayOf("2027-01-04")).toBe(1);
    expect(eachDate("2026-12-30", "2027-01-02")).toHaveLength(4);
    expect(isLocalDate("2027-02-29")).toBe(false);
    expect(isLocalDate("2028-02-29")).toBe(true);
  });

  it("parses and formats clock times", () => {
    expect(parseTime("09:30")).toBe(570);
    expect(parseTime("24:00")).toBe(1440);
    expect(parseTime("24:30")).toBeNull();
    expect(parseTime("9:30")).toBeNull();
    expect(formatTime(570)).toBe("09:30");
  });
});
