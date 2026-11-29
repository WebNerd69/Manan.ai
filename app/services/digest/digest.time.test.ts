import { describe, expect, it } from "vitest";
import { getDigestWindow, isValidTimeZone } from "./digest.time";

describe("digest timezone windows", () => {
  it("validates IANA zones", () => { expect(isValidTimeZone("Asia/Kolkata")).toBe(true); expect(isValidTimeZone("Mars/Olympus")).toBe(false); });
  it("uses local midnight across the spring DST change", () => {
    const now = new Date("2026-03-08T16:00:00.000Z"), window = getDigestWindow("today", "America/New_York", now);
    expect(window.start.toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(window.end.toISOString()).toBe("2026-03-09T04:00:00.000Z");
    expect(window.end.getTime() - window.start.getTime()).toBe(23 * 60 * 60 * 1000);
  });
  it("uses a 25 hour day across the fall DST change", () => {
    const window = getDigestWindow("today", "America/New_York", new Date("2026-11-01T18:00:00.000Z"));
    expect(window.start.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(window.end.toISOString()).toBe("2026-11-02T05:00:00.000Z");
    expect(window.end.getTime() - window.start.getTime()).toBe(25 * 60 * 60 * 1000);
  });
  it("defines week as the previous seven 24-hour periods", () => {
    const now = new Date("2026-11-29T12:00:00.000Z"), window = getDigestWindow("week", "Asia/Kolkata", now);
    expect(window.end).toEqual(now); expect(window.end.getTime() - window.start.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
  });
});
