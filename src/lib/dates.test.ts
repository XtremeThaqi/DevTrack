import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { formatDay, formatDayTime } from "./dates";

const zone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = "Europe/Belgrade";
});
afterEach(() => {
  process.env.TZ = zone;
});

describe("dates", () => {
  it("shows a day-only value as written, in any time zone", () => {
    expect(formatDay("2027-01-08")).toBe("8 Jan 2027");
    process.env.TZ = "America/Los_Angeles";
    expect(formatDay("2027-01-08")).toBe("8 Jan 2027");
    expect(formatDayTime("2027-01-08")).toBe("8 Jan 2027");
  });

  it("shows a timestamp in the viewer's time zone, with the time only when asked", () => {
    expect(formatDay("2026-12-11T15:05:00Z")).toBe("11 Dec 2026");
    expect(formatDayTime("2026-12-11T15:05:00Z")).toBe("11 Dec 2026, 16:05");
    expect(formatDayTime("2026-12-31T23:30:00Z")).toBe("1 Jan 2027, 00:30");
  });

  it("returns null for anything unreadable", () => {
    for (const value of [null, undefined, "", "soon", "2026-13-01", "2026-02-00"]) {
      expect(formatDay(value)).toBeNull();
      expect(formatDayTime(value)).toBeNull();
    }
  });
});
