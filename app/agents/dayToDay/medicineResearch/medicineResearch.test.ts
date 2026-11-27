import { describe, expect, it } from "vitest";
import { medicineResearchPrompt } from "./medicineResearch.prompt";

describe("medicineResearchAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(medicineResearchPrompt.length).toBeGreaterThan(10);
  });
});
