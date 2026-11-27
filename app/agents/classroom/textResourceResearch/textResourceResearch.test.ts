import { describe, expect, it } from "vitest";
import { textResourceResearchPrompt } from "./textResourceResearch.prompt";

describe("textResourceResearchAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(textResourceResearchPrompt.length).toBeGreaterThan(10);
  });
});
