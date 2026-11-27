import { describe, expect, it } from "vitest";
import { brainstormingTechResearcherPrompt } from "./brainstormingTechResearcher.prompt";

describe("brainstormingTechResearcherAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(brainstormingTechResearcherPrompt.length).toBeGreaterThan(10);
  });
});
