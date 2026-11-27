import { describe, expect, it } from "vitest";
import { lectureSummaryGenPrompt } from "./lectureSummaryGen.prompt";

describe("lectureSummaryGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(lectureSummaryGenPrompt.length).toBeGreaterThan(10);
  });
});
