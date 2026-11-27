import { describe, expect, it } from "vitest";
import { dayToDayManagerPrompt } from "./dayToDayManager.prompt";

describe("dayToDayManagerAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(dayToDayManagerPrompt.length).toBeGreaterThan(10);
  });
});
