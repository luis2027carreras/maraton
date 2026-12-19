import { describe, expect, it } from "vitest";
import {
  distanceInputValue, distanceToMeters, formatDistance, formatDuration, formatPace,
  metersToDistance, paceFromDistanceDuration, parseUnits,
} from "@/lib/units";

describe("distance conversion", () => {
  it("converts both ways", () => {
    expect(distanceToMeters(5, "metric")).toBe(5000);
    expect(distanceToMeters(1, "imperial")).toBeCloseTo(1609.344, 3);
    expect(metersToDistance(10000, "imperial")).toBeCloseTo(6.2137, 4);
    expect(metersToDistance(10000, "metric")).toBe(10);
  });
  it("round-trips the value shown in a form", () => {
    for (const m of [800, 5600, 21097.5, 42195]) {
      for (const u of ["metric", "imperial"] as const) {
        const shown = distanceInputValue(m, u);
        expect(distanceInputValue(distanceToMeters(shown, u), u)).toBe(shown);
      }
    }
  });
  it("treats anything but 'imperial' as metric", () => {
    expect(parseUnits("imperial")).toBe("imperial");
    expect(parseUnits("metric")).toBe("metric");
    expect(parseUnits(undefined)).toBe("metric");
    expect(parseUnits("MI")).toBe("metric");
  });
});

describe("formatDistance", () => {
  it("formats km and miles", () => {
    expect(formatDistance(8500, "metric", "run")).toBe("8.5 km");
    expect(formatDistance(8500, "imperial", "run")).toBe("5.3 mi");
    expect(formatDistance(800, "metric", "run")).toBe("800 m");
    expect(formatDistance(800, "imperial", "run")).toBe("0.50 mi");
    expect(formatDistance(402.336, "imperial", "run")).toBe("0.25 mi");
  });
  it("uses meters/yards for swims and always meters for rowing", () => {
    expect(formatDistance(1500, "metric", "swim")).toBe("1,500 m");
    expect(formatDistance(1500, "imperial", "swim")).toBe("1,640 yd");
    expect(formatDistance(5000, "imperial", "row")).toBe("5,000 m");
  });
  it("shows a dash for invalid input", () => {
    expect(formatDistance(NaN, "metric")).toBe("—");
    expect(formatDistance(-1, "metric")).toBe("—");
  });
});

describe("formatPace", () => {
  it("runs: min/km and min/mi", () => {
    expect(formatPace(300, "metric", "run")).toBe("5:00 /km");
    expect(formatPace(300, "imperial", "run")).toBe("8:03 /mi");
  });
  it("rides: km/h and mph", () => {
    expect(formatPace(144, "metric", "ride")).toBe("25.0 km/h");
    expect(formatPace(144, "imperial", "ride")).toBe("15.5 mph");
  });
  it("swims and rows", () => {
    expect(formatPace(1000, "metric", "swim")).toBe("1:40 /100 m");
    expect(formatPace(1000, "imperial", "swim")).toBe("1:31 /100 yd");
    expect(formatPace(300, "imperial", "row")).toBe("2:30 /500 m");
  });
  it("carries seconds instead of printing :60", () => {
    expect(formatPace(299.6, "metric", "run")).toBe("5:00 /km");
  });
  it("derives pace from distance and time", () => {
    expect(paceFromDistanceDuration(5000, 1500)).toBe(300);
    expect(paceFromDistanceDuration(0, 1500)).toBeNull();
    expect(formatPace(0, "metric", "run")).toBe("—");
  });
});

describe("formatDuration", () => {
  it("formats seconds, minutes and hours", () => {
    expect(formatDuration(45)).toBe("45 s");
    expect(formatDuration(600)).toBe("10 min");
    expect(formatDuration(90 * 60)).toBe("1 h 30 min");
    expect(formatDuration(3600)).toBe("1 h");
    expect(formatDuration(150)).toBe("2:30 min");
    expect(formatDuration(0)).toBe("—");
  });
});
