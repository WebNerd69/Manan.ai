import { describe, expect, it } from "vitest";
import { dayToDayMdMergerContextGenPrompt } from "./dayToDayMdMergerContextGen.prompt";

describe("dayToDayMdMergerContextGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(dayToDayMdMergerContextGenPrompt.length).toBeGreaterThan(10);
  });
});
