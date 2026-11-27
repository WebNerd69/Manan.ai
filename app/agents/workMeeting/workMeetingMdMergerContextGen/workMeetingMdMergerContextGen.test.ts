import { describe, expect, it } from "vitest";
import { workMeetingMdMergerContextGenPrompt } from "./workMeetingMdMergerContextGen.prompt";

describe("workMeetingMdMergerContextGenAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(workMeetingMdMergerContextGenPrompt.length).toBeGreaterThan(10);
  });
});
