import { describe, expect, it } from "vitest";
import { isValidTimeZone, utcToLocalInput, zonedToUtc } from "@/lib/time";

describe("time helpers", () => {
  it("converts wall-clock time to UTC across offsets", () => {
    expect(zonedToUtc("2026-12-19T07:00", "UTC").toISOString()).toBe("2026-12-19T07:00:00.000Z");
    expect(zonedToUtc("2026-12-19T07:00", "America/New_York").toISOString()).toBe("2026-12-19T12:00:00.000Z");
    expect(zonedToUtc("2026-07-01T07:00", "America/New_York").toISOString()).toBe("2026-07-01T11:00:00.000Z");
    expect(zonedToUtc("2026-12-19T07:00", "Asia/Kolkata").toISOString()).toBe("2026-12-19T01:30:00.000Z");
  });
  it("round-trips through utcToLocalInput", () => {
    for (const tz of ["UTC", "Europe/Berlin", "Australia/Sydney", "America/Los_Angeles"]) {
      const iso = zonedToUtc("2026-03-08T09:30", tz).toISOString();
      expect(utcToLocalInput(iso, tz)).toBe("2026-03-08T09:30");
    }
  });
  it("validates timezone names", () => {
    expect(isValidTimeZone("Europe/Paris")).toBe(true);
    expect(isValidTimeZone("Not/AZone")).toBe(false);
  });
});
