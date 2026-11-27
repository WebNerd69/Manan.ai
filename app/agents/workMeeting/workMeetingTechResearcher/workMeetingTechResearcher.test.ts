import { describe, expect, it } from "vitest";
import { workMeetingTechResearcherPrompt } from "./workMeetingTechResearcher.prompt";

describe("workMeetingTechResearcherAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(workMeetingTechResearcherPrompt.length).toBeGreaterThan(10);
  });
});
