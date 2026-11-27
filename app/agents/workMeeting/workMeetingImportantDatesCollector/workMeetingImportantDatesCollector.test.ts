import { describe, expect, it } from "vitest";
import { workMeetingImportantDatesCollectorPrompt } from "./workMeetingImportantDatesCollector.prompt";

describe("workMeetingImportantDatesCollectorAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(workMeetingImportantDatesCollectorPrompt.length).toBeGreaterThan(10);
  });
});
