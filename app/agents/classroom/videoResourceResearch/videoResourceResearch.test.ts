import { describe, expect, it } from "vitest";
import { videoResourceResearchPrompt } from "./videoResourceResearch.prompt";

describe("videoResourceResearchAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(videoResourceResearchPrompt.length).toBeGreaterThan(10);
  });
});
