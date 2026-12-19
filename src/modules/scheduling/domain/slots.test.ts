import { describe, expect, it } from "vitest";
import { defaultSchedule } from "./availability";
import {
  computeSlots,
  groupSlotsByDate,
  isSlotAvailable,
  type SlotRules,
} from "./slots";

const schedule = defaultSchedule("Europe/Madrid"); // Mon-Fri 9-14, 16-19
const rules: SlotRules = {
  durationMinutes: 60,
  slotIntervalMinutes: null,
  bufferBeforeMinutes: 0,
  bufferAfterMinutes: 0,
  minNoticeMinutes: 0,
  maxDaysAhead: 60,
};
// Monday 4 Jan 2027, Madrid is UTC+1.
const monday = {
  from: new Date("2027-01-04T00:00:00+01:00"),
  to: new Date("2027-01-05T00:00:00+01:00"),
};
const now = new Date("2027-01-01T12:00:00Z");
const iso = (slots: Date[]) => slots.map((s) => s.toISOString());

describe("computeSlots", () => {
  it("fills the opening ranges with slots of the event's duration", () => {
    const slots = computeSlots({ schedule, rules, busy: [], now, ...monday });
    expect(slots).toHaveLength(8); // 9,10,11,12,13 + 16,17,18
    expect(slots[0].toISOString()).toBe("2027-01-04T08:00:00.000Z");
    expect(slots.at(-1)?.toISOString()).toBe("2027-01-04T17:00:00.000Z");
  });

  it("uses a custom interval between starts", () => {
    const slots = computeSlots({
      schedule,
      rules: { ...rules, slotIntervalMinutes: 30 },
      busy: [],
      now,
      ...monday,
    });
    // 9:00..13:00 every 30' = 9 starts; 16:00..18:00 = 5 starts.
    expect(slots).toHaveLength(14);
  });

  it("is empty on closed days", () => {
    const sunday = {
      from: new Date("2027-01-03T00:00:00+01:00"),
      to: new Date("2027-01-04T00:00:00+01:00"),
    };
    expect(computeSlots({ schedule, rules, busy: [], now, ...sunday })).toEqual(
      [],
    );
  });

  it("skips slots that overlap a booking, including buffers", () => {
    const busy = [
      {
        start: new Date("2027-01-04T09:00:00Z"),
        end: new Date("2027-01-04T10:00:00Z"),
      },
    ]; // 10-11 Madrid
    const plain = computeSlots({ schedule, rules, busy, now, ...monday });
    expect(iso(plain)).not.toContain("2027-01-04T09:00:00.000Z");
    expect(iso(plain)).toContain("2027-01-04T08:00:00.000Z");
    expect(iso(plain)).toContain("2027-01-04T10:00:00.000Z");

    const buffered = computeSlots({
      schedule,
      rules: { ...rules, bufferAfterMinutes: 15 },
      busy,
      now,
      ...monday,
    });
    // The 9:00 slot (8:00Z) would run into the booking with its buffer after.
    expect(iso(buffered)).not.toContain("2027-01-04T08:00:00.000Z");
  });

  it("respects minimum notice and the booking horizon", () => {
    const nowMonday = new Date("2027-01-04T09:30:00Z"); // 10:30 Madrid
    const slots = computeSlots({
      schedule,
      rules: { ...rules, minNoticeMinutes: 120 },
      busy: [],
      now: nowMonday,
      ...monday,
    });
    expect(slots[0].toISOString()).toBe("2027-01-04T12:00:00.000Z");

    const far = {
      from: new Date("2027-01-11T00:00:00+01:00"),
      to: new Date("2027-01-12T00:00:00+01:00"),
    };
    expect(
      computeSlots({
        schedule,
        rules: { ...rules, maxDaysAhead: 6 },
        busy: [],
        now: nowMonday,
        ...far,
      }),
    ).toEqual([]);
  });

  it("keeps local opening hours across the DST change", () => {
    const after = {
      from: new Date("2027-03-29T00:00:00+02:00"),
      to: new Date("2027-03-30T00:00:00+02:00"),
    };
    const slots = computeSlots({
      schedule,
      rules: { ...rules, maxDaysAhead: 365 },
      busy: [],
      now,
      ...after,
    });
    expect(slots[0].toISOString()).toBe("2027-03-29T07:00:00.000Z"); // 9:00 CEST
  });

  it("checks a single slot and groups by the viewer's date", () => {
    const query = { schedule, rules, busy: [], now };
    expect(isSlotAvailable(query, new Date("2027-01-04T08:00:00Z"))).toBe(true);
    expect(isSlotAvailable(query, new Date("2027-01-04T08:10:00Z"))).toBe(
      false,
    );
    expect(isSlotAvailable(query, new Date("2027-01-04T13:00:00Z"))).toBe(
      false,
    ); // 14:00 lunch

    const slots = computeSlots({ ...query, ...monday });
    const inMexico = groupSlotsByDate(slots, "America/Mexico_City");
    expect([...inMexico.keys()]).toEqual(["2027-01-04"]);
    const inTokyo = groupSlotsByDate(slots, "Asia/Tokyo");
    expect([...inTokyo.keys()]).toEqual(["2027-01-04", "2027-01-05"]);
  });
});
