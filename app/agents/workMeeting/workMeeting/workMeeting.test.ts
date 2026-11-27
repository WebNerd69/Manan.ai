import { describe, expect, it } from "vitest";
import { workMeetingPrompt } from "./workMeeting.prompt";

describe("workMeetingAgent", () => {
  it("defines a focused agent instruction", () => {
    expect(workMeetingPrompt.length).toBeGreaterThan(10);
  });
});
