import { describe, expect, it } from "vitest";
import { dayToDayMdMergerContextGenPrompt } from "./dayToDayMdMergerContextGen.prompt";

describe("dayToDayMdMergerContextGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(dayToDayMdMergerContextGenPrompt.length).toBeGreaterThan(10);
    expect(dayToDayMdMergerContextGenPrompt.indexOf("Day summary")).toBeLessThan(dayToDayMdMergerContextGenPrompt.indexOf("Things to remember"));
    expect(dayToDayMdMergerContextGenPrompt).toContain("Include each discussed medicine name");
  });
});
